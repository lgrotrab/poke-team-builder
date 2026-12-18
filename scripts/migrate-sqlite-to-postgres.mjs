#!/usr/bin/env node

import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import zlib from "node:zlib";
import { Client } from "pg";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(SCRIPT_DIR, "..");

const SQLITE_PATH = path.join(PROJECT_ROOT, "data", "pokeapi.sqlite");
const SCHEMA_SQL_PATH = path.join(PROJECT_ROOT, "db", "schema.sql");
const DEFAULT_LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/poke_team_builder";

// Lotes moderados para equilibrar velocidade de inserção e uso de memória ao descomprimir JSONs grandes
const ENTRIES_BATCH_SIZE = 200;
const SUBRESOURCES_BATCH_SIZE = 200;

function loadEnvIfPresent() {
  const envPath = path.join(PROJECT_ROOT, ".env");
  if (typeof process.loadEnvFile === "function" && fs.existsSync(envPath)) {
    process.loadEnvFile(envPath);
  }
}

function decompressToJsonText(blob) {
  return zlib.brotliDecompressSync(Buffer.from(blob)).toString("utf8");
}

function createPgClient() {
  const connectionString = process.env.DATABASE_URL?.trim() || DEFAULT_LOCAL_DATABASE_URL;
  const config = { connectionString };
  if (process.env.DATABASE_SSL === "true") {
    config.ssl = { rejectUnauthorized: false };
  }
  return new Client(config);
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

// Confere contagens exatas e registros-chave no PostgreSQL antes de efetivar a transação
async function validateMigratedData(pgClient, expectedCounts) {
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
      `Contagens divergentes após migração: esperado=${JSON.stringify(expectedCounts)}, obtido=${JSON.stringify(actual)}`,
    );
  }

  const pikachuById = await pgClient.query(
    "SELECT payload FROM entries WHERE resource = 'pokemon' AND id = 25",
  );
  const pikachuBySlug = await pgClient.query(
    "SELECT id, payload FROM entries WHERE resource = 'pokemon' AND slug = 'pikachu' ORDER BY id ASC LIMIT 1",
  );
  const encounters = await pgClient.query(
    "SELECT payload FROM subresources WHERE resource = 'pokemon' AND parent_id = 25 AND subresource = 'encounters'",
  );
  const chain = await pgClient.query(
    "SELECT slug, payload FROM entries WHERE resource = 'evolution-chain' AND id = 10",
  );
  const machine = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'machine' AND id = 1",
  );
  const characteristic = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'characteristic' AND id = 1",
  );
  const negative = await pgClient.query(
    "SELECT slug FROM entries WHERE resource = 'move-ailment' AND id = -1",
  );
  const roseli = await pgClient.query(
    "SELECT id FROM entries WHERE resource = 'item' AND slug = 'roseli-berry' ORDER BY id ASC LIMIT 1",
  );
  const meta = await pgClient.query(
    "SELECT is_singleton, payload FROM resources WHERE name = 'meta'",
  );

  if (pikachuById.rows[0]?.payload?.name !== "pikachu") {
    throw new Error("Validação falhou: pokemon/25 ausente ou inválido.");
  }
  if (pikachuBySlug.rows[0]?.id !== 25) {
    throw new Error("Validação falhou: consulta por slug 'pikachu' não retornou ID 25.");
  }
  if (!Array.isArray(encounters.rows[0]?.payload) || encounters.rows[0].payload.length === 0) {
    throw new Error("Validação falhou: sub-recurso pokemon/25/encounters inválido.");
  }
  if (chain.rows[0]?.slug !== null || chain.rows[0]?.payload?.id !== 10) {
    throw new Error("Validação falhou: evolution-chain/10 inválido.");
  }
  if (machine.rows[0]?.id !== 1 || characteristic.rows[0]?.id !== 1) {
    throw new Error("Validação falhou: registros machine/1 ou characteristic/1 ausentes.");
  }
  if (negative.rows[0]?.slug !== "unknown") {
    throw new Error("Validação falhou: move-ailment/-1 ausente.");
  }
  if (roseli.rows[0]?.id !== 723) {
    throw new Error(
      "Validação falhou: desempate de slug duplicado 'roseli-berry' não retornou ID 723.",
    );
  }
  if (meta.rows[0]?.is_singleton !== true || typeof meta.rows[0]?.payload?.hash !== "string") {
    throw new Error("Validação falhou: recurso singleton 'meta' inválido.");
  }
}

async function main() {
  const startedAt = Date.now();
  loadEnvIfPresent();

  if (!fs.existsSync(SQLITE_PATH)) {
    throw new Error(`Arquivo SQLite de origem não encontrado em ${SQLITE_PATH}`);
  }

  const schemaSql = await fsp.readFile(SCHEMA_SQL_PATH, "utf8");
  const sqliteDb = new DatabaseSync(SQLITE_PATH, { readOnly: true });
  const pgClient = createPgClient();

  try {
    await pgClient.connect();
    console.log("1/5 Garantindo schema no PostgreSQL...");
    await pgClient.query(schemaSql);

    const expectedCounts = {
      resources: sqliteDb.prepare("SELECT COUNT(*) AS count FROM resources").get().count,
      entries: sqliteDb.prepare("SELECT COUNT(*) AS count FROM entries").get().count,
      subresources: sqliteDb.prepare("SELECT COUNT(*) AS count FROM subresources").get().count,
    };

    console.log(
      `Origem SQLite: ${expectedCounts.resources} resources, ${expectedCounts.entries} entries, ${expectedCounts.subresources} subresources`,
    );

    await pgClient.query("BEGIN");
    try {
      await pgClient.query(
        "TRUNCATE TABLE subresources, entries, resources, sync_metadata RESTART IDENTITY CASCADE",
      );

      // 1. Recursos (51 linhas)
      console.log("2/5 Migrando tabela resources...");
      const resourceRows = sqliteDb
        .prepare(
          "SELECT name, is_singleton, record_count, payload FROM resources ORDER BY name ASC",
        )
        .all();

      for (const row of resourceRows) {
        const isSingleton = row.is_singleton === 1;
        const payloadJson =
          row.payload !== null && row.payload !== undefined
            ? decompressToJsonText(row.payload)
            : null;

        await pgClient.query(
          "INSERT INTO resources (name, is_singleton, record_count, payload) VALUES ($1, $2, $3, $4::jsonb)",
          [row.name, isSingleton, row.record_count, payloadJson],
        );
      }

      // 2. Registros principais (entries) em lotes
      console.log("3/5 Migrando tabela entries em lotes...");
      const entriesStmt = sqliteDb.prepare(
        "SELECT resource, id, slug, payload FROM entries ORDER BY resource ASC, id ASC",
      );
      let entriesBatch = [];
      let migratedEntries = 0;

      for (const row of entriesStmt.iterate()) {
        entriesBatch.push({
          resource: row.resource,
          id: row.id,
          slug: row.slug ?? null,
          payload: decompressToJsonText(row.payload),
        });

        if (entriesBatch.length >= ENTRIES_BATCH_SIZE) {
          await flushEntriesBatch(pgClient, entriesBatch);
          migratedEntries += entriesBatch.length;
          entriesBatch = [];
          if (migratedEntries % 2000 === 0 || migratedEntries === expectedCounts.entries) {
            console.log(`  entries migrados: ${migratedEntries}/${expectedCounts.entries}`);
          }
        }
      }
      if (entriesBatch.length > 0) {
        await flushEntriesBatch(pgClient, entriesBatch);
        migratedEntries += entriesBatch.length;
        console.log(`  entries migrados: ${migratedEntries}/${expectedCounts.entries}`);
      }

      // 3. Sub-recursos (subresources) em lotes
      console.log("4/5 Migrando tabela subresources e sync_metadata...");
      const subStmt = sqliteDb.prepare(
        "SELECT resource, parent_id, subresource, payload FROM subresources ORDER BY resource ASC, parent_id ASC, subresource ASC",
      );
      let subBatch = [];
      let migratedSubs = 0;

      for (const row of subStmt.iterate()) {
        subBatch.push({
          resource: row.resource,
          parentId: row.parent_id,
          subresource: row.subresource,
          payload: decompressToJsonText(row.payload),
        });

        if (subBatch.length >= SUBRESOURCES_BATCH_SIZE) {
          await flushSubresourcesBatch(pgClient, subBatch);
          migratedSubs += subBatch.length;
          subBatch = [];
        }
      }
      if (subBatch.length > 0) {
        await flushSubresourcesBatch(pgClient, subBatch);
        migratedSubs += subBatch.length;
      }
      console.log(`  subresources migrados: ${migratedSubs}/${expectedCounts.subresources}`);

      // 4. Metadados de sincronização (atualizando schema_version e compression para PostgreSQL JSONB)
      const metadataMap = new Map();
      const metadataRows = sqliteDb
        .prepare("SELECT key, value FROM sync_metadata ORDER BY key ASC")
        .all();
      for (const row of metadataRows) {
        metadataMap.set(row.key, row.value);
      }
      metadataMap.set("schema_version", "2");
      metadataMap.set("compression", "jsonb-lz4");
      metadataMap.set("migrated_from", "data/pokeapi.sqlite");
      metadataMap.set("migrated_at", new Date().toISOString());

      for (const [key, value] of metadataMap.entries()) {
        await pgClient.query("INSERT INTO sync_metadata (key, value) VALUES ($1, $2)", [
          key,
          value,
        ]);
      }

      console.log("5/5 Validando integridade e efetivando transação...");
      await validateMigratedData(pgClient, expectedCounts);
      await pgClient.query("COMMIT");
    } catch (error) {
      await pgClient.query("ROLLBACK");
      throw error;
    }

    // Atualiza estatísticas do otimizador de consultas do PostgreSQL após carga em massa
    await pgClient.query("ANALYZE sync_metadata, resources, entries, subresources");

    const sizeResult = await pgClient.query(`
      SELECT
        pg_size_pretty(pg_database_size(current_database())) AS db_size,
        pg_size_pretty(pg_total_relation_size('resources')) AS resources_size,
        pg_size_pretty(pg_total_relation_size('entries')) AS entries_size,
        pg_size_pretty(pg_total_relation_size('subresources')) AS subresources_size
    `);
    const sizes = sizeResult.rows[0];
    const elapsedSeconds = ((Date.now() - startedAt) / 1000).toFixed(2);

    console.log("\n=== Migração SQLite -> PostgreSQL concluída com sucesso ===");
    console.log(`Tempo total:         ${elapsedSeconds}s`);
    console.log(`resources:           ${expectedCounts.resources} (${sizes.resources_size})`);
    console.log(`entries:             ${expectedCounts.entries} (${sizes.entries_size})`);
    console.log(`subresources:        ${expectedCounts.subresources} (${sizes.subresources_size})`);
    console.log(`Tamanho total do DB: ${sizes.db_size}`);
  } finally {
    sqliteDb.close();
    await pgClient.end();
  }
}

main().catch((error) => {
  console.error("\nErro durante a migração SQLite -> PostgreSQL:", error);
  process.exitCode = 1;
});
