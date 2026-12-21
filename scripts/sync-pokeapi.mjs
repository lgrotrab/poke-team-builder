#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import * as nodeModule from "node:module";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { Client } from "pg";
import sharp from "sharp";
import { buildPostgresClientConfig } from "../lib/postgres-config.js";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");

const SCHEMA_SQL_PATH = path.join(PROJECT_ROOT, "db", "schema.sql");

const SPRITES_DIR = path.join(PROJECT_ROOT, "public", "sprites");
const OFFICIAL_ARTWORK_DIR = path.join(SPRITES_DIR, "official-artwork");
const FRONT_DEFAULT_DIR = path.join(SPRITES_DIR, "front-default");

const API_DATA_REPO_URL = "https://github.com/PokeAPI/api-data.git";
const SPRITES_REPO_URL = "https://github.com/PokeAPI/sprites.git";
const SCHEMA_VERSION = "2";

const DEFAULT_SPRITES_REF = "master";
const DEFAULT_CONCURRENCY = 16;
const DEFAULT_ARTWORK_QUALITY = 80;
const SPRITE_DOWNLOAD_TIMEOUT_MS = 20_000;
const MAX_DOWNLOAD_RETRIES = 3;
const ENTRIES_BATCH_SIZE = 200;
const SUBRESOURCES_BATCH_SIZE = 200;

const POKEAPI_URL_PREFIX_REGEX = /^(?:https?:\/\/pokeapi\.co)?\/api\/v2\/(.*)$/i;
const OFFICIAL_ARTWORK_URL_REGEX =
  /^https?:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/[^/]+\/sprites\/pokemon\/other\/official-artwork\/(\d+)\.png$/i;
const FRONT_DEFAULT_URL_REGEX =
  /^https?:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\/[^/]+\/sprites\/pokemon\/(\d+)\.png$/i;
const GITHUB_SPRITE_URL_REGEX = /^https?:\/\/raw\.githubusercontent\.com\/PokeAPI\/sprites\//i;
const GITHUB_CRIES_URL_REGEX = /^https?:\/\/raw\.githubusercontent\.com\/PokeAPI\/cries\//i;
const NUMERIC_ID_REGEX = /^-?\d+$/;

// Carrega arquivos .env na mesma ordem de prioridade do Next.js sem sobrescrever variáveis já definidas
function loadEnvIfPresent() {
  if (typeof process.loadEnvFile !== "function") {
    return;
  }

  const nodeEnv = process.env.NODE_ENV || "development";
  const envFiles = [
    `.env.${nodeEnv}.local`,
    ...(nodeEnv === "test" ? [] : [".env.local"]),
    `.env.${nodeEnv}`,
    ".env",
  ];

  for (const filename of envFiles) {
    const envPath = path.join(PROJECT_ROOT, filename);
    if (fs.existsSync(envPath)) {
      process.loadEnvFile(envPath);
    }
  }
}

function createPgClient() {
  return new Client(buildPostgresClientConfig(process.env));
}

// Registra a resolução do atalho "@/" para importar o catálogo real de lib/pokemon-mappers.js
// mantendo compatibilidade com qualquer versão do Node 22+
function registerProjectAliasLoader() {
  if (typeof nodeModule.registerHooks === "function") {
    nodeModule.registerHooks({
      resolve(specifier, context, nextResolve) {
        if (specifier.startsWith("@/")) {
          const target = path.join(PROJECT_ROOT, specifier.slice(2));
          const resolved = fs.existsSync(target) ? target : `${target}.js`;
          return { url: pathToFileURL(resolved).href, shortCircuit: true };
        }
        return nextResolve(specifier, context);
      },
    });
    return;
  }

  const loaderCode = `
    import fs from "node:fs";
    import path from "node:path";
    import { pathToFileURL } from "node:url";
    const root = ${JSON.stringify(PROJECT_ROOT)};
    export async function resolve(specifier, context, nextResolve) {
      if (specifier.startsWith("@/")) {
        const target = path.join(root, specifier.slice(2));
        const resolved = fs.existsSync(target) ? target : target + ".js";
        return { url: pathToFileURL(resolved).href, shortCircuit: true };
      }
      return nextResolve(specifier, context);
    }
  `;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(loaderCode, "utf8").toString("base64")}`;
  nodeModule.register(dataUrl, import.meta.url);
}

// Lê argumentos opcionais de linha de comando para permitir futuras expansões sem editar o script
function parseCliArgs(argv) {
  const options = {
    apiDataRef: null,
    spritesRef: DEFAULT_SPRITES_REF,
    concurrency: DEFAULT_CONCURRENCY,
    artworkQuality: DEFAULT_ARTWORK_QUALITY,
    forceSprites: false,
    skipSprites: false,
    extraPokemonIds: [],
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--ref" && argv[i + 1]) {
      options.apiDataRef = argv[i + 1];
      i += 1;
    } else if (arg === "--sprites-ref" && argv[i + 1]) {
      options.spritesRef = argv[i + 1];
      i += 1;
    } else if (arg === "--concurrency" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 64) {
        options.concurrency = parsed;
      }
      i += 1;
    } else if (arg === "--artwork-quality" && argv[i + 1]) {
      const parsed = Number(argv[i + 1]);
      if (Number.isInteger(parsed) && parsed >= 40 && parsed <= 100) {
        options.artworkQuality = parsed;
      }
      i += 1;
    } else if (arg === "--extra-pokemon-ids" && argv[i + 1]) {
      options.extraPokemonIds = argv[i + 1]
        .split(",")
        .map((item) => Number(item.trim()))
        .filter((id) => Number.isInteger(id) && id > 0);
      i += 1;
    } else if (arg === "--force-sprites") {
      options.forceSprites = true;
    } else if (arg === "--skip-sprites") {
      options.skipSprites = true;
    }
  }

  return options;
}

function formatBytes(bytes) {
  const mb = (bytes / 1_000_000).toFixed(2);
  const mib = (bytes / (1024 * 1024)).toFixed(2);
  return `${mb} MB (${mib} MiB / ${bytes.toLocaleString("en-US")} bytes)`;
}

async function getDirectorySizeBytes(dirPath) {
  let total = 0;
  let fileCount = 0;

  if (!fs.existsSync(dirPath)) {
    return { total, fileCount };
  }

  const entries = await fsp.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const nested = await getDirectorySizeBytes(fullPath);
      total += nested.total;
      fileCount += nested.fileCount;
    } else if (entry.isFile()) {
      const stat = await fsp.stat(fullPath);
      total += stat.size;
      fileCount += 1;
    }
  }

  return { total, fileCount };
}

function runGit(args, cwd) {
  return execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}

// Faz clone raso (--depth=1) do PokeAPI/api-data em pasta temporária
function cloneApiData(destDir, ref) {
  if (!ref) {
    execFileSync("git", ["clone", "--depth=1", API_DATA_REPO_URL, destDir], {
      stdio: "inherit",
    });
  } else if (/^[0-9a-f]{7,40}$/i.test(ref)) {
    fs.mkdirSync(destDir, { recursive: true });
    runGit(["init"], destDir);
    runGit(["remote", "add", "origin", API_DATA_REPO_URL], destDir);
    execFileSync("git", ["fetch", "--depth=1", "origin", ref], {
      cwd: destDir,
      stdio: "inherit",
    });
    runGit(["checkout", "FETCH_HEAD"], destDir);
  } else {
    execFileSync("git", ["clone", "--depth=1", "--branch", ref, API_DATA_REPO_URL, destDir], {
      stdio: "inherit",
    });
  }

  const commitSha = runGit(["rev-parse", "HEAD"], destDir);
  const commitDate = runGit(["show", "-s", "--format=%cI", "HEAD"], destDir);
  return { commitSha, commitDate };
}

// Consulta o commit atual do PokeAPI/sprites sem clonar o repositório
function resolveSpritesCommit(spritesRef) {
  try {
    const output = runGit(["ls-remote", SPRITES_REPO_URL, spritesRef], PROJECT_ROOT);
    const firstLine = output.split("\n")[0]?.trim();
    if (firstLine) {
      return firstLine.split(/\s+/)[0] ?? spritesRef;
    }
  } catch {
    // Se não for possível resolver o hash remoto, mantém o nome da referência
  }
  return spritesRef;
}

async function delay(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function mapWithConcurrency(items, concurrency, mapper) {
  if (items.length === 0) {
    return [];
  }

  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await mapper(items[index], index);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

// Baixa um arquivo binário com retry automático e diferencia 404 (ausente na fonte) de falha de rede
async function downloadBufferWithRetry(url, attempt = 0) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), SPRITE_DOWNLOAD_TIMEOUT_MS);

  try {
    const response = await fetch(url, { signal: controller.signal });

    if (response.status === 404) {
      return { status: "missing", buffer: null };
    }

    if (!response.ok) {
      if ((response.status === 429 || response.status >= 500) && attempt < MAX_DOWNLOAD_RETRIES) {
        await delay(400 * 2 ** attempt);
        return downloadBufferWithRetry(url, attempt + 1);
      }
      throw new Error(`HTTP ${response.status} ao baixar ${url}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    return { status: "ok", buffer: Buffer.from(arrayBuffer) };
  } catch (error) {
    if (attempt < MAX_DOWNLOAD_RETRIES) {
      await delay(400 * 2 ** attempt);
      return downloadBufferWithRetry(url, attempt + 1);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function writeFileAtomically(finalPath, content) {
  const tempPath = `${finalPath}.tmp-${process.pid}-${Date.now()}`;
  await fsp.writeFile(tempPath, content);
  await fsp.rename(tempPath, finalPath);
}

// Remove arquivos .webp que não fazem mais parte do catálogo atual
async function removeOrphanSprites(dirPath, allowedIds) {
  if (!fs.existsSync(dirPath)) {
    return 0;
  }

  let removed = 0;
  const entries = await fsp.readdir(dirPath, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isFile()) {
      continue;
    }
    const match = /^(\d+)\.webp$/.exec(entry.name);
    const id = match ? Number(match[1]) : null;
    if (id === null || !allowedIds.has(id)) {
      await fsp.unlink(path.join(dirPath, entry.name));
      removed += 1;
    }
  }
  return removed;
}

// Baixa e converte para WebP apenas official-artwork e front_default dos Pokémon do catálogo
async function syncCatalogSprites(targetIds, options) {
  await fsp.mkdir(OFFICIAL_ARTWORK_DIR, { recursive: true });
  await fsp.mkdir(FRONT_DEFAULT_DIR, { recursive: true });

  const targetIdSet = new Set(targetIds);
  const availableOfficialArtworkIds = new Set();
  const availableFrontDefaultIds = new Set();

  const stats = {
    officialArtworkDownloaded: 0,
    officialArtworkReused: 0,
    officialArtworkMissing: [],
    frontDefaultDownloaded: 0,
    frontDefaultReused: 0,
    frontDefaultMissing: [],
    orphansRemoved: 0,
  };

  if (options.skipSprites) {
    for (const id of targetIds) {
      if (fs.existsSync(path.join(OFFICIAL_ARTWORK_DIR, `${id}.webp`))) {
        availableOfficialArtworkIds.add(id);
        stats.officialArtworkReused += 1;
      } else {
        stats.officialArtworkMissing.push(id);
      }

      if (fs.existsSync(path.join(FRONT_DEFAULT_DIR, `${id}.webp`))) {
        availableFrontDefaultIds.add(id);
        stats.frontDefaultReused += 1;
      } else {
        stats.frontDefaultMissing.push(id);
      }
    }

    return { availableOfficialArtworkIds, availableFrontDefaultIds, stats };
  }

  const jobs = [];
  for (const id of targetIds) {
    jobs.push({
      id,
      kind: "official-artwork",
      sourceUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/${options.spritesRef}/sprites/pokemon/other/official-artwork/${id}.png`,
      outputPath: path.join(OFFICIAL_ARTWORK_DIR, `${id}.webp`),
    });
    jobs.push({
      id,
      kind: "front-default",
      sourceUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/${options.spritesRef}/sprites/pokemon/${id}.png`,
      outputPath: path.join(FRONT_DEFAULT_DIR, `${id}.webp`),
    });
  }

  let completed = 0;
  const totalJobs = jobs.length;

  await mapWithConcurrency(jobs, options.concurrency, async (job) => {
    if (!options.forceSprites && fs.existsSync(job.outputPath)) {
      if (job.kind === "official-artwork") {
        availableOfficialArtworkIds.add(job.id);
        stats.officialArtworkReused += 1;
      } else {
        availableFrontDefaultIds.add(job.id);
        stats.frontDefaultReused += 1;
      }
      completed += 1;
      return;
    }

    const download = await downloadBufferWithRetry(job.sourceUrl);
    if (download.status === "missing") {
      if (fs.existsSync(job.outputPath)) {
        await fsp.unlink(job.outputPath);
      }
      if (job.kind === "official-artwork") {
        stats.officialArtworkMissing.push(job.id);
      } else {
        stats.frontDefaultMissing.push(job.id);
      }
      completed += 1;
      return;
    }

    // official-artwork usa WebP lossy otimizado; front_default usa WebP lossless para preservar pixel art
    const webpBuffer =
      job.kind === "official-artwork"
        ? await sharp(download.buffer)
            .webp({ quality: options.artworkQuality, alphaQuality: 90, effort: 5 })
            .toBuffer()
        : await sharp(download.buffer).webp({ lossless: true, effort: 5 }).toBuffer();

    await writeFileAtomically(job.outputPath, webpBuffer);

    if (job.kind === "official-artwork") {
      availableOfficialArtworkIds.add(job.id);
      stats.officialArtworkDownloaded += 1;
    } else {
      availableFrontDefaultIds.add(job.id);
      stats.frontDefaultDownloaded += 1;
    }

    completed += 1;
    if (completed % 250 === 0 || completed === totalJobs) {
      console.log(`  Sprites processados: ${completed}/${totalJobs}`);
    }
  });

  stats.orphansRemoved += await removeOrphanSprites(OFFICIAL_ARTWORK_DIR, targetIdSet);
  stats.orphansRemoved += await removeOrphanSprites(FRONT_DEFAULT_DIR, targetIdSet);

  return { availableOfficialArtworkIds, availableFrontDefaultIds, stats };
}

function isNonEnglishLocalizedItem(item) {
  return (
    item !== null &&
    typeof item === "object" &&
    !Array.isArray(item) &&
    item.language !== null &&
    typeof item.language === "object" &&
    typeof item.language.name === "string" &&
    item.language.name !== "en"
  );
}

// Reescreve URLs da PokéAPI para /api/data/... e sprites/cries conforme disponibilidade local,
// além de remover entradas de idiomas diferentes de inglês ("en")
function transformPayload(value, context) {
  if (typeof value === "string") {
    const apiMatch = POKEAPI_URL_PREFIX_REGEX.exec(value);
    if (apiMatch) {
      context.counters.rewrittenApiUrls += 1;
      return `/api/data/${apiMatch[1]}`;
    }

    const officialMatch = OFFICIAL_ARTWORK_URL_REGEX.exec(value);
    if (officialMatch) {
      const spriteId = Number(officialMatch[1]);
      if (context.availableOfficialArtworkIds.has(spriteId)) {
        context.counters.rewrittenLocalSprites += 1;
        return `/sprites/official-artwork/${spriteId}.webp`;
      }
      context.counters.nulledSprites += 1;
      return null;
    }

    const frontMatch = FRONT_DEFAULT_URL_REGEX.exec(value);
    if (frontMatch) {
      const spriteId = Number(frontMatch[1]);
      if (context.availableFrontDefaultIds.has(spriteId)) {
        context.counters.rewrittenLocalSprites += 1;
        return `/sprites/front-default/${spriteId}.webp`;
      }
      context.counters.nulledSprites += 1;
      return null;
    }

    if (GITHUB_SPRITE_URL_REGEX.test(value)) {
      context.counters.nulledSprites += 1;
      return null;
    }

    if (GITHUB_CRIES_URL_REGEX.test(value)) {
      context.counters.nulledCries += 1;
      return null;
    }

    if (value.includes("pokeapi.co") || value.includes("raw.githubusercontent.com")) {
      context.unexpectedExternalUrls.push(value);
    }

    return value;
  }

  if (Array.isArray(value)) {
    const filtered = [];
    for (const item of value) {
      if (isNonEnglishLocalizedItem(item)) {
        context.counters.removedNonEnglishItems += 1;
        continue;
      }
      filtered.push(transformPayload(item, context));
    }
    return filtered;
  }

  if (value !== null && typeof value === "object") {
    const result = {};
    for (const [key, nested] of Object.entries(value)) {
      result[key] = transformPayload(nested, context);
    }
    return result;
  }

  return value;
}

async function flushEntriesBatch(pgClient, batch) {
  if (batch.length === 0) {
    return;
  }

  const resources = new Array(batch.length);
  const ids = new Array(batch.length);
  const slugs = new Array(batch.length);
  const payloads = new Array(batch.length);

  for (let i = 0; i < batch.length; i += 1) {
    resources[i] = batch[i].resource;
    ids[i] = batch[i].id;
    slugs[i] = batch[i].slug;
    payloads[i] = batch[i].payload;
  }

  await pgClient.query(
    `
      INSERT INTO entries (resource, id, slug, payload)
      SELECT *
      FROM UNNEST($1::text[], $2::integer[], $3::text[], $4::jsonb[])
    `,
    [resources, ids, slugs, payloads],
  );
}

async function flushSubresourcesBatch(pgClient, batch) {
  if (batch.length === 0) {
    return;
  }

  const resources = new Array(batch.length);
  const parentIds = new Array(batch.length);
  const subresources = new Array(batch.length);
  const payloads = new Array(batch.length);

  for (let i = 0; i < batch.length; i += 1) {
    resources[i] = batch[i].resource;
    parentIds[i] = batch[i].parentId;
    subresources[i] = batch[i].subresource;
    payloads[i] = batch[i].payload;
  }

  await pgClient.query(
    `
      INSERT INTO subresources (resource, parent_id, subresource, payload)
      SELECT *
      FROM UNNEST($1::text[], $2::integer[], $3::text[], $4::jsonb[])
    `,
    [resources, parentIds, subresources, payloads],
  );
}

// Valida contagens e integridade dos dados ingeridos no PostgreSQL antes do COMMIT
async function validateSyncedDatabase(pgClient, expectedCounts) {
  const countsResult = await pgClient.query(`
    SELECT
      (SELECT COUNT(*)::int FROM resources) AS resources,
      (SELECT COUNT(*)::int FROM entries) AS entries,
      (SELECT COUNT(*)::int FROM subresources) AS subresources
  `);
  const actual = countsResult.rows[0];

  if (
    actual.resources !== expectedCounts.resources ||
    actual.entries !== expectedCounts.entries ||
    actual.subresources !== expectedCounts.subresources
  ) {
    throw new Error(
      `Contagens divergentes na validação: esperado=${JSON.stringify(expectedCounts)}, obtido=${JSON.stringify(actual)}`,
    );
  }

  const pikachuById = await pgClient.query(
    "SELECT payload FROM entries WHERE resource = 'pokemon' AND id = 25",
  );
  const pikachuBySlug = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'pokemon' AND slug = 'pikachu' ORDER BY id ASC LIMIT 1",
  );
  const pikachuEncounters = await pgClient.query(
    "SELECT payload FROM subresources WHERE resource = 'pokemon' AND parent_id = 25 AND subresource = 'encounters'",
  );
  const evolutionChain = await pgClient.query(
    "SELECT payload FROM entries WHERE resource = 'evolution-chain' AND id = 10",
  );
  const machine = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'machine' AND id = 1",
  );
  const characteristic = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'characteristic' AND id = 1",
  );
  const negativeAilment = await pgClient.query(
    "SELECT slug FROM entries WHERE resource = 'move-ailment' AND id = -1",
  );
  const roseliBerry = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'item' AND slug = 'roseli-berry' ORDER BY id ASC LIMIT 1",
  );
  const metaResource = await pgClient.query(
    "SELECT is_singleton, payload FROM resources WHERE name = 'meta'",
  );

  const pikachu = pikachuById.rows[0]?.payload;
  const chain = evolutionChain.rows[0]?.payload;

  if (
    !pikachu ||
    pikachuBySlug.rows[0]?.id !== 25 ||
    !Array.isArray(pikachuEncounters.rows[0]?.payload) ||
    !chain ||
    machine.rows[0]?.id !== 1 ||
    characteristic.rows[0]?.id !== 1 ||
    negativeAilment.rows[0]?.slug !== "unknown" ||
    roseliBerry.rows[0]?.id !== 723 ||
    metaResource.rows[0]?.is_singleton !== true
  ) {
    throw new Error(
      "Um ou mais registros essenciais de validação não foram encontrados no PostgreSQL.",
    );
  }

  if (pikachu.name !== "pikachu") {
    throw new Error("Payload de pokemon/25 inválido.");
  }
  if (pikachu.species?.url !== "/api/data/pokemon-species/25/") {
    throw new Error(`URL de espécie não reescrita corretamente: ${pikachu.species?.url}`);
  }
  if (pikachu.location_area_encounters !== "/api/data/pokemon/25/encounters") {
    throw new Error(
      `URL de encounters não reescrita corretamente: ${pikachu.location_area_encounters}`,
    );
  }
  if (
    pikachu.sprites?.other?.["official-artwork"]?.front_default !==
    "/sprites/official-artwork/25.webp"
  ) {
    throw new Error(
      `Sprite official-artwork de Pikachu inesperado: ${pikachu.sprites?.other?.["official-artwork"]?.front_default}`,
    );
  }
  if (pikachu.sprites?.front_default !== "/sprites/front-default/25.webp") {
    throw new Error(
      `Sprite front_default de Pikachu inesperado: ${pikachu.sprites?.front_default}`,
    );
  }
  if (pikachu.sprites?.front_shiny !== null || pikachu.sprites?.back_default !== null) {
    throw new Error("Sprites fora do escopo não foram zerados para null.");
  }

  const serializedPikachu = JSON.stringify(pikachu);
  if (
    serializedPikachu.includes("pokeapi.co") ||
    serializedPikachu.includes("raw.githubusercontent.com")
  ) {
    throw new Error("Encontrada referência externa residual em pokemon/25.");
  }

  if (!chain?.chain?.species?.url?.startsWith("/api/data/pokemon-species/")) {
    throw new Error("Payload de evolution-chain/10 inválido.");
  }
}

async function main() {
  const startedAt = Date.now();
  const options = parseCliArgs(process.argv.slice(2));
  loadEnvIfPresent();

  registerProjectAliasLoader();
  const { buildCatalogEntries } = await import("../lib/pokemon-mappers.js");
  const schemaSql = await fsp.readFile(SCHEMA_SQL_PATH, "utf8");

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "pokeapi-sync-"));
  const repoDir = path.join(tempDir, "api-data");
  const pgClient = createPgClient();

  try {
    console.log("1/5 Clonando PokeAPI/api-data (--depth=1) em pasta temporária...");
    const { commitSha, commitDate } = cloneApiData(repoDir, options.apiDataRef);
    const spritesCommit = resolveSpritesCommit(options.spritesRef);
    console.log(`  api-data commit: ${commitSha} (${commitDate})`);
    console.log(`  sprites ref: ${options.spritesRef} (${spritesCommit})`);

    const v2Root = path.join(repoDir, "data", "api", "v2");
    if (!fs.existsSync(v2Root)) {
      throw new Error(`Diretório esperado não encontrado em PokeAPI/api-data: ${v2Root}`);
    }

    console.log("2/5 Calculando catálogo de Pokémon usando buildCatalogEntries...");
    const pokemonIndex = JSON.parse(
      await fsp.readFile(path.join(v2Root, "pokemon", "index.json"), "utf8"),
    );
    const catalogEntries = buildCatalogEntries(pokemonIndex.results);
    const targetSpriteIds = Array.from(
      new Set([...catalogEntries.map((entry) => entry.id), ...options.extraPokemonIds]),
    ).toSorted((a, b) => a - b);
    console.log(
      `  Pokémon no catálogo: ${catalogEntries.length} (IDs alvo de sprites: ${targetSpriteIds.length})`,
    );

    console.log("3/5 Baixando e convertendo sprites para WebP em public/sprites/...");
    const {
      availableOfficialArtworkIds,
      availableFrontDefaultIds,
      stats: spriteStats,
    } = await syncCatalogSprites(targetSpriteIds, options);

    console.log("4/5 Ingerindo todos os recursos no PostgreSQL em transação atômica...");
    const transformContext = {
      availableOfficialArtworkIds,
      availableFrontDefaultIds,
      counters: {
        rewrittenApiUrls: 0,
        rewrittenLocalSprites: 0,
        nulledSprites: 0,
        nulledCries: 0,
        removedNonEnglishItems: 0,
      },
      unexpectedExternalUrls: [],
    };

    const topDirs = (await fsp.readdir(v2Root, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .toSorted((a, b) => a.localeCompare(b));

    const pokemonSlugs = [];
    const resourceSummaries = [];
    let totalEntries = 0;
    let totalSubresources = 0;

    await pgClient.connect();
    await pgClient.query(schemaSql);

    await pgClient.query("BEGIN");
    try {
      await pgClient.query(
        "TRUNCATE TABLE subresources, entries, resources, sync_metadata RESTART IDENTITY CASCADE",
      );

      for (const resourceName of topDirs) {
        const resourceDir = path.join(v2Root, resourceName);
        const children = await fsp.readdir(resourceDir, { withFileTypes: true });
        const idDirs = children
          .filter((child) => child.isDirectory() && NUMERIC_ID_REGEX.test(child.name))
          .map((child) => ({ name: child.name, id: Number(child.name) }))
          .toSorted((a, b) => a.id - b.id);

        if (idDirs.length === 0) {
          // Recursos singleton sem IDs filhos (ex.: meta)
          const singletonFile = path.join(resourceDir, "index.json");
          if (fs.existsSync(singletonFile)) {
            const raw = JSON.parse(await fsp.readFile(singletonFile, "utf8"));
            const transformed = transformPayload(raw, transformContext);
            await pgClient.query(
              "INSERT INTO resources (name, is_singleton, record_count, payload) VALUES ($1, TRUE, 0, $2::jsonb)",
              [resourceName, JSON.stringify(transformed)],
            );
            resourceSummaries.push({ name: resourceName, count: 0, subCount: 0, singleton: true });
          }
          continue;
        }

        // Registra o recurso pai antes dos filhos para satisfazer a chave estrangeira
        await pgClient.query(
          "INSERT INTO resources (name, is_singleton, record_count, payload) VALUES ($1, FALSE, 0, NULL)",
          [resourceName],
        );

        let resourceCount = 0;
        let resourceSubCount = 0;
        let entriesBatch = [];
        let subBatch = [];

        for (const idDir of idDirs) {
          const entryDir = path.join(resourceDir, idDir.name);
          const entryItems = await fsp.readdir(entryDir, { withFileTypes: true });

          for (const item of entryItems) {
            if (item.isFile() && item.name === "index.json") {
              const raw = JSON.parse(await fsp.readFile(path.join(entryDir, "index.json"), "utf8"));
              const transformed = transformPayload(raw, transformContext);
              const slug =
                typeof transformed?.name === "string" && transformed.name.length > 0
                  ? transformed.name
                  : null;

              entriesBatch.push({
                resource: resourceName,
                id: idDir.id,
                slug,
                payload: JSON.stringify(transformed),
              });
              resourceCount += 1;
              totalEntries += 1;

              if (resourceName === "pokemon" && slug) {
                pokemonSlugs.push(slug);
              }
            } else if (item.isDirectory()) {
              const subFile = path.join(entryDir, item.name, "index.json");
              if (fs.existsSync(subFile)) {
                const rawSub = JSON.parse(await fsp.readFile(subFile, "utf8"));
                const transformedSub = transformPayload(rawSub, transformContext);
                subBatch.push({
                  resource: resourceName,
                  parentId: idDir.id,
                  subresource: item.name,
                  payload: JSON.stringify(transformedSub),
                });
                resourceSubCount += 1;
                totalSubresources += 1;
              }
            }
          }

          if (entriesBatch.length >= ENTRIES_BATCH_SIZE) {
            await flushEntriesBatch(pgClient, entriesBatch);
            entriesBatch = [];
            if (subBatch.length >= SUBRESOURCES_BATCH_SIZE) {
              await flushSubresourcesBatch(pgClient, subBatch);
              subBatch = [];
            }
          }
        }

        // Garante que todos os registros pais foram inseridos antes dos sub-recursos restantes
        if (entriesBatch.length > 0) {
          await flushEntriesBatch(pgClient, entriesBatch);
        }
        if (subBatch.length > 0) {
          await flushSubresourcesBatch(pgClient, subBatch);
        }

        await pgClient.query("UPDATE resources SET record_count = $1 WHERE name = $2", [
          resourceCount,
          resourceName,
        ]);

        resourceSummaries.push({
          name: resourceName,
          count: resourceCount,
          subCount: resourceSubCount,
          singleton: false,
        });
      }

      if (transformContext.unexpectedExternalUrls.length > 0) {
        throw new Error(
          `Foram encontradas ${transformContext.unexpectedExternalUrls.length} URLs externas inesperadas: ${transformContext.unexpectedExternalUrls.slice(0, 5).join(", ")}`,
        );
      }

      const syncedAt = new Date().toISOString();
      const metadataPairs = [
        ["schema_version", SCHEMA_VERSION],
        ["synced_at", syncedAt],
        ["source_repo", "PokeAPI/api-data"],
        ["source_commit", commitSha],
        ["source_commit_date", commitDate],
        ["sprites_repo", "PokeAPI/sprites"],
        ["sprites_ref", options.spritesRef],
        ["sprites_commit", spritesCommit],
        ["compression", "jsonb-lz4"],
        ["language_filter", "en"],
        ["resource_count", String(resourceSummaries.length)],
        ["record_count", String(totalEntries)],
        ["subresource_count", String(totalSubresources)],
        ["pokemon_slug_count", String(new Set(pokemonSlugs).size)],
        ["catalog_pokemon_count", String(catalogEntries.length)],
        ["sprites_official_artwork_count", String(availableOfficialArtworkIds.size)],
        ["sprites_front_default_count", String(availableFrontDefaultIds.size)],
      ];

      for (const [key, value] of metadataPairs) {
        await pgClient.query("INSERT INTO sync_metadata (key, value) VALUES ($1, $2)", [
          key,
          value,
        ]);
      }

      console.log("5/5 Validando integridade no PostgreSQL e efetivando transação...");
      await validateSyncedDatabase(pgClient, {
        resources: resourceSummaries.length,
        entries: totalEntries,
        subresources: totalSubresources,
      });

      await pgClient.query("COMMIT");
    } catch (error) {
      await pgClient.query("ROLLBACK");
      throw error;
    }

    await pgClient.query("ANALYZE sync_metadata, resources, entries, subresources");

    const sizeResult = await pgClient.query(`
      SELECT
        pg_size_pretty(pg_database_size(current_database())) AS db_size,
        pg_size_pretty(pg_total_relation_size('resources')) AS resources_size,
        pg_size_pretty(pg_total_relation_size('entries')) AS entries_size,
        pg_size_pretty(pg_total_relation_size('subresources')) AS subresources_size
    `);
    const sizes = sizeResult.rows[0];

    const artworkSize = await getDirectorySizeBytes(OFFICIAL_ARTWORK_DIR);
    const frontDefaultSize = await getDirectorySizeBytes(FRONT_DEFAULT_DIR);
    const totalSpritesBytes = artworkSize.total + frontDefaultSize.total;
    const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(1);

    console.log("\n=== Sincronização concluída com sucesso (PostgreSQL) ===");
    console.log(`Tempo total: ${elapsedSeconds}s`);
    console.log(`Fonte api-data: PokeAPI/api-data @ ${commitSha}`);
    console.log(`Fonte sprites:  PokeAPI/sprites @ ${options.spritesRef} (${spritesCommit})`);
    console.log(`Recursos ingeridos:     ${resourceSummaries.length} (${sizes.resources_size})`);
    console.log(`Registros (entries):    ${totalEntries} (${sizes.entries_size})`);
    console.log(`Sub-recursos:           ${totalSubresources} (${sizes.subresources_size})`);
    console.log(`Tamanho total do DB:    ${sizes.db_size}`);
    console.log(`Slugs de Pokémon:       ${new Set(pokemonSlugs).size}`);
    console.log(`Catálogo (Gen 1–9+reg): ${catalogEntries.length}`);
    console.log(`URLs da API reescritas: ${transformContext.counters.rewrittenApiUrls}`);
    console.log(`Sprites locais ligados: ${transformContext.counters.rewrittenLocalSprites}`);
    console.log(`Sprites fora do escopo (null): ${transformContext.counters.nulledSprites}`);
    console.log(`Áudios cries fora do escopo (null): ${transformContext.counters.nulledCries}`);
    console.log(
      `Textos fora de 'en' removidos: ${transformContext.counters.removedNonEnglishItems}`,
    );
    console.log("\n--- Sprites locais ---");
    console.log(
      `official-artwork: ${availableOfficialArtworkIds.size}/${targetSpriteIds.length} (baixados: ${spriteStats.officialArtworkDownloaded}, reaproveitados: ${spriteStats.officialArtworkReused}, ausentes 404: ${spriteStats.officialArtworkMissing.length})`,
    );
    console.log(
      `front-default:    ${availableFrontDefaultIds.size}/${targetSpriteIds.length} (baixados: ${spriteStats.frontDefaultDownloaded}, reaproveitados: ${spriteStats.frontDefaultReused}, ausentes 404: ${spriteStats.frontDefaultMissing.length})`,
    );
    if (spriteStats.officialArtworkMissing.length > 0) {
      console.log(`  IDs sem official-artwork: ${spriteStats.officialArtworkMissing.join(", ")}`);
    }
    if (spriteStats.frontDefaultMissing.length > 0) {
      console.log(`  IDs sem front-default: ${spriteStats.frontDefaultMissing.join(", ")}`);
    }
    if (spriteStats.orphansRemoved > 0) {
      console.log(`  Sprites órfãos removidos: ${spriteStats.orphansRemoved}`);
    }
    console.log("\n--- Tamanhos de sprites ---");
    console.log(
      `public/sprites/official-artwork/: ${formatBytes(artworkSize.total)} (${artworkSize.fileCount} arquivos)`,
    );
    console.log(
      `public/sprites/front-default/:    ${formatBytes(frontDefaultSize.total)} (${frontDefaultSize.fileCount} arquivos)`,
    );
    console.log(
      `public/sprites/ (total):          ${formatBytes(totalSpritesBytes)} (${artworkSize.fileCount + frontDefaultSize.fileCount} arquivos)`,
    );

    const spritesMiB = totalSpritesBytes / (1024 * 1024);
    if (spritesMiB >= 60) {
      console.warn(
        `\n[ALERTA] public/sprites/ atingiu ${spritesMiB.toFixed(2)} MiB (alvo ideal < 60 MiB).`,
      );
    }
  } finally {
    await pgClient.end().catch(() => {});
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error("\nErro durante a sincronização da PokéAPI:", error);
  process.exitCode = 1;
});
