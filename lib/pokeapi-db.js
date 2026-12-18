import { Pool } from "pg";

export const LOCAL_API_BASE_PATH = "/api/data";
export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_HTTP_PAGE_LIMIT = 100;

const DEFAULT_LOCAL_DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/poke_team_builder";
const GLOBAL_DB_KEY = "__pokeApiPostgresPool";

const SAFE_SEGMENT_REGEX = /^[a-z0-9-]+$/;
const INTEGER_ID_REGEX = /^-?\d+$/;
const NON_NEGATIVE_INT_REGEX = /^\d+$/;
const MAX_SEGMENT_LENGTH = 64;

// Erro padronizado para consultas na camada de dados (400 para parâmetros inválidos, 404 para ausência)
export class LocalPokeApiError extends Error {
  constructor(message, status, requestPath) {
    super(message);
    this.name = "LocalPokeApiError";
    this.status = status;
    this.path = requestPath;
  }
}

function getDbPool() {
  const cached = globalThis[GLOBAL_DB_KEY];
  if (cached) {
    return cached;
  }

  const connectionString = process.env.DATABASE_URL?.trim() || DEFAULT_LOCAL_DATABASE_URL;
  const poolConfig = {
    connectionString,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  };

  if (process.env.DATABASE_SSL === "true") {
    poolConfig.ssl = { rejectUnauthorized: false };
  }

  // Reaproveita o mesmo pool entre requisições e recarregamentos em desenvolvimento
  const pool = new Pool(poolConfig);
  globalThis[GLOBAL_DB_KEY] = pool;
  return pool;
}

export async function closeLocalPokeApiDb() {
  const cached = globalThis[GLOBAL_DB_KEY];
  if (cached) {
    delete globalThis[GLOBAL_DB_KEY];
    await cached.end();
  }
}

function normalizeResourceSegment(segment, requestPath) {
  if (typeof segment !== "string") {
    throw new LocalPokeApiError("Nome de recurso inválido.", 400, requestPath);
  }
  const normalized = segment.trim().toLowerCase();
  if (
    !normalized ||
    normalized.length > MAX_SEGMENT_LENGTH ||
    !SAFE_SEGMENT_REGEX.test(normalized)
  ) {
    throw new LocalPokeApiError("Nome de recurso inválido.", 400, requestPath);
  }
  return normalized;
}

function parseIdOrSlugSegment(segment, requestPath) {
  if (typeof segment !== "string") {
    throw new LocalPokeApiError("Identificador de registro inválido.", 400, requestPath);
  }
  const normalized = segment.trim().toLowerCase();
  if (!normalized || normalized.length > MAX_SEGMENT_LENGTH) {
    throw new LocalPokeApiError("Identificador de registro inválido.", 400, requestPath);
  }

  if (INTEGER_ID_REGEX.test(normalized)) {
    const id = Number(normalized);
    if (!Number.isSafeInteger(id)) {
      throw new LocalPokeApiError(
        "Identificador numérico fora do limite suportado.",
        400,
        requestPath,
      );
    }
    return { kind: "id", id };
  }

  if (SAFE_SEGMENT_REGEX.test(normalized)) {
    return { kind: "slug", slug: normalized };
  }

  throw new LocalPokeApiError("Identificador de registro inválido.", 400, requestPath);
}

function formatResourceListItem(resource, row) {
  const url = `${LOCAL_API_BASE_PATH}/${resource}/${row.id}/`;
  if (row.slug !== null && row.slug !== undefined) {
    return { name: row.slug, url };
  }
  return { url };
}

function buildPaginationEnvelope(resource, count, rows, limit, offset) {
  const nextOffset = offset + limit;
  const next =
    nextOffset < count
      ? `${LOCAL_API_BASE_PATH}/${resource}?offset=${nextOffset}&limit=${limit}`
      : null;

  let previous = null;
  if (offset > 0) {
    const prevOffset = Math.max(0, offset - limit);
    const prevLimit = offset < limit ? offset : limit;
    previous = `${LOCAL_API_BASE_PATH}/${resource}?offset=${prevOffset}&limit=${prevLimit}`;
  }

  return {
    count,
    next,
    previous,
    results: rows.map((row) => formatResourceListItem(resource, row)),
  };
}

// Valida parâmetros de paginação (?limit=&offset=) e aplica teto seguro nas chamadas HTTP
export function parsePaginationParams(
  searchParams,
  { enforceMaxLimit = true, requestPath = LOCAL_API_BASE_PATH } = {},
) {
  const rawLimit = searchParams?.get?.("limit") ?? null;
  const rawOffset = searchParams?.get?.("offset") ?? null;

  let limit = DEFAULT_PAGE_LIMIT;
  if (rawLimit !== null && rawLimit !== "") {
    if (!NON_NEGATIVE_INT_REGEX.test(rawLimit)) {
      throw new LocalPokeApiError(
        "Parâmetro 'limit' inválido. Informe um número inteiro positivo.",
        400,
        requestPath,
      );
    }
    const parsedLimit = Number(rawLimit);
    if (!Number.isSafeInteger(parsedLimit) || parsedLimit < 1) {
      throw new LocalPokeApiError(
        "Parâmetro 'limit' inválido. Informe um número inteiro maior ou igual a 1.",
        400,
        requestPath,
      );
    }
    limit = enforceMaxLimit ? Math.min(parsedLimit, MAX_HTTP_PAGE_LIMIT) : parsedLimit;
  }

  let offset = 0;
  if (rawOffset !== null && rawOffset !== "") {
    if (!NON_NEGATIVE_INT_REGEX.test(rawOffset)) {
      throw new LocalPokeApiError(
        "Parâmetro 'offset' inválido. Informe um número inteiro maior ou igual a 0.",
        400,
        requestPath,
      );
    }
    const parsedOffset = Number(rawOffset);
    if (!Number.isSafeInteger(parsedOffset) || parsedOffset < 0) {
      throw new LocalPokeApiError(
        "Parâmetro 'offset' inválido. Informe um número inteiro maior ou igual a 0.",
        400,
        requestPath,
      );
    }
    offset = parsedOffset;
  }

  return { limit, offset };
}

// Retorna os metadados gravados durante a sincronização ou carga do banco PostgreSQL
export async function getLocalSyncMetadata() {
  const pool = getDbPool();
  const { rows } = await pool.query("SELECT key, value FROM sync_metadata ORDER BY key ASC");
  const metadata = {};
  for (const row of rows) {
    metadata[row.key] = row.value;
  }
  return metadata;
}

// Retorna o modelo e a versão do motor PostgreSQL em execução
export async function getLocalDatabaseInfo() {
  const pool = getDbPool();
  const { rows } = await pool.query("SELECT current_setting('server_version') AS version");
  const rawVersion = typeof rows[0]?.version === "string" ? rows[0].version.trim() : null;
  return {
    model: "PostgreSQL",
    version: rawVersion ? rawVersion.split(/\s+/)[0] : null,
  };
}

// Retorna o diretório raiz com todos os recursos disponíveis em /api/data/...
export async function getLocalResourceDirectory() {
  const pool = getDbPool();
  const { rows } = await pool.query("SELECT name FROM resources ORDER BY name ASC");
  const directory = {};
  for (const row of rows) {
    directory[row.name] = `${LOCAL_API_BASE_PATH}/${row.name}/`;
  }
  return directory;
}

// Consulta a listagem paginada de um recurso (ou o payload completo para recursos singleton como "meta")
export async function getLocalResourceList(
  resource,
  { limit = DEFAULT_PAGE_LIMIT, offset = 0, enforceMaxLimit = true } = {},
) {
  const requestPath = `${LOCAL_API_BASE_PATH}/${resource}`;
  const normalizedResource = normalizeResourceSegment(resource, requestPath);
  const pool = getDbPool();

  const metaResult = await pool.query(
    "SELECT name, is_singleton, record_count, payload FROM resources WHERE name = $1",
    [normalizedResource],
  );
  const meta = metaResult.rows[0];
  if (!meta) {
    throw new LocalPokeApiError(
      `Recurso '${normalizedResource}' não encontrado.`,
      404,
      requestPath,
    );
  }

  if (meta.is_singleton === true) {
    return meta.payload;
  }

  const effectiveLimit = enforceMaxLimit ? Math.min(limit, MAX_HTTP_PAGE_LIMIT) : limit;
  const { rows } = await pool.query(
    "SELECT id, slug FROM entries WHERE resource = $1 ORDER BY id ASC LIMIT $2 OFFSET $3",
    [normalizedResource, effectiveLimit, offset],
  );
  return buildPaginationEnvelope(
    normalizedResource,
    Number(meta.record_count),
    rows,
    effectiveLimit,
    offset,
  );
}

// Retorna todos os itens de um recurso ordenados por ID sem truncamento (uso interno do app)
export async function getLocalAllResourceItems(resource) {
  const requestPath = `${LOCAL_API_BASE_PATH}/${resource}`;
  const normalizedResource = normalizeResourceSegment(resource, requestPath);
  const pool = getDbPool();

  const metaResult = await pool.query(
    "SELECT name, is_singleton, record_count, payload FROM resources WHERE name = $1",
    [normalizedResource],
  );
  const meta = metaResult.rows[0];
  if (!meta) {
    throw new LocalPokeApiError(
      `Recurso '${normalizedResource}' não encontrado.`,
      404,
      requestPath,
    );
  }

  if (meta.is_singleton === true) {
    return meta.payload;
  }

  const { rows } = await pool.query(
    "SELECT id, slug FROM entries WHERE resource = $1 ORDER BY id ASC",
    [normalizedResource],
  );
  return {
    count: Number(meta.record_count),
    next: null,
    previous: null,
    results: rows.map((row) => formatResourceListItem(normalizedResource, row)),
  };
}

// Verifica rapidamente via índice se existe ao menos um registro com o slug informado
export async function hasLocalResourceSlug(resource, slug) {
  const requestPath = `${LOCAL_API_BASE_PATH}/${resource}/${slug}`;
  const normalizedResource = normalizeResourceSegment(resource, requestPath);
  const normalizedSlug = String(slug ?? "")
    .trim()
    .toLowerCase();

  if (
    !normalizedSlug ||
    normalizedSlug.length > MAX_SEGMENT_LENGTH ||
    !SAFE_SEGMENT_REGEX.test(normalizedSlug)
  ) {
    return false;
  }

  const pool = getDbPool();
  const { rowCount } = await pool.query(
    "SELECT 1 FROM entries WHERE resource = $1 AND slug = $2 LIMIT 1",
    [normalizedResource, normalizedSlug],
  );
  return (rowCount ?? 0) > 0;
}

// Consulta um registro individual pelo ID numérico (incluindo negativos) ou pelo slug
export async function getLocalResourceEntry(resource, idOrSlug) {
  const requestPath = `${LOCAL_API_BASE_PATH}/${resource}/${idOrSlug}`;
  const normalizedResource = normalizeResourceSegment(resource, requestPath);
  const identifier = parseIdOrSlugSegment(String(idOrSlug), requestPath);
  const pool = getDbPool();

  const result =
    identifier.kind === "id"
      ? await pool.query("SELECT payload FROM entries WHERE resource = $1 AND id = $2", [
          normalizedResource,
          identifier.id,
        ])
      : await pool.query(
          "SELECT payload FROM entries WHERE resource = $1 AND slug = $2 ORDER BY id ASC LIMIT 1",
          [normalizedResource, identifier.slug],
        );

  const row = result.rows[0];
  if (!row) {
    throw new LocalPokeApiError(
      `Registro '${idOrSlug}' não encontrado em '${normalizedResource}'.`,
      404,
      requestPath,
    );
  }

  return row.payload;
}

// Consulta um sub-recurso (ex.: pokemon/1/encounters ou pokemon/sparkit/encounters)
export async function getLocalSubresource(resource, idOrSlug, subresource) {
  const requestPath = `${LOCAL_API_BASE_PATH}/${resource}/${idOrSlug}/${subresource}`;
  const normalizedResource = normalizeResourceSegment(resource, requestPath);
  const identifier = parseIdOrSlugSegment(String(idOrSlug), requestPath);
  const normalizedSubresource = normalizeResourceSegment(subresource, requestPath);
  const pool = getDbPool();

  let parentId;
  if (identifier.kind === "id") {
    parentId = identifier.id;
  } else {
    const entryResult = await pool.query(
      "SELECT id FROM entries WHERE resource = $1 AND slug = $2 ORDER BY id ASC LIMIT 1",
      [normalizedResource, identifier.slug],
    );
    const entryRow = entryResult.rows[0];
    if (!entryRow) {
      throw new LocalPokeApiError(
        `Registro '${idOrSlug}' não encontrado em '${normalizedResource}'.`,
        404,
        requestPath,
      );
    }
    parentId = entryRow.id;
  }

  const subResult = await pool.query(
    "SELECT payload FROM subresources WHERE resource = $1 AND parent_id = $2 AND subresource = $3",
    [normalizedResource, parentId, normalizedSubresource],
  );
  const subRow = subResult.rows[0];
  if (!subRow) {
    throw new LocalPokeApiError(
      `Sub-recurso '${normalizedSubresource}' não encontrado para '${normalizedResource}/${idOrSlug}'.`,
      404,
      requestPath,
    );
  }

  return subRow.payload;
}

// Resolve uma consulta a partir dos segmentos da rota e query string
export async function queryLocalPokeApiBySegments(
  segments = [],
  searchParams = null,
  { enforceMaxLimit = true } = {},
) {
  const cleanSegments = segments.filter(
    (segment) => typeof segment === "string" && segment.length > 0,
  );
  const requestPath =
    cleanSegments.length > 0
      ? `${LOCAL_API_BASE_PATH}/${cleanSegments.join("/")}`
      : LOCAL_API_BASE_PATH;

  if (cleanSegments.length === 0) {
    return getLocalResourceDirectory();
  }

  if (cleanSegments.length === 1) {
    const [resource] = cleanSegments;
    const { limit, offset } = parsePaginationParams(searchParams, {
      enforceMaxLimit,
      requestPath,
    });
    return getLocalResourceList(resource, { limit, offset, enforceMaxLimit });
  }

  if (cleanSegments.length === 2) {
    const [resource, idOrSlug] = cleanSegments;
    return getLocalResourceEntry(resource, idOrSlug);
  }

  if (cleanSegments.length === 3) {
    const [resource, idOrSlug, subresource] = cleanSegments;
    return getLocalSubresource(resource, idOrSlug, subresource);
  }

  throw new LocalPokeApiError("Caminho de recurso não encontrado.", 404, requestPath);
}

// Resolve diretamente um caminho relativo ("/pokemon/1", "/pokemon/1/encounters")
// ou uma URL já reescrita ("/api/data/pokemon/1/") diretamente contra o PostgreSQL
export async function resolveLocalPokeApiPath(endpointOrUrl, { enforceMaxLimit = false } = {}) {
  if (typeof endpointOrUrl !== "string" || endpointOrUrl.trim().length === 0) {
    throw new LocalPokeApiError("Endereço de recurso inválido.", 400, LOCAL_API_BASE_PATH);
  }

  const trimmed = endpointOrUrl.trim();
  let parsedUrl;
  try {
    parsedUrl = new URL(trimmed, "http://local.pokeapi");
  } catch {
    throw new LocalPokeApiError("Endereço de recurso malformado.", 400, trimmed);
  }

  let pathname = parsedUrl.pathname;
  if (pathname === LOCAL_API_BASE_PATH || pathname.startsWith(`${LOCAL_API_BASE_PATH}/`)) {
    pathname = pathname.slice(LOCAL_API_BASE_PATH.length);
  }

  const rawSegments = pathname.split("/").filter(Boolean);
  const segments = [];
  for (const segment of rawSegments) {
    try {
      segments.push(decodeURIComponent(segment));
    } catch {
      throw new LocalPokeApiError("Segmento de URL malformado.", 400, parsedUrl.pathname);
    }
  }

  return queryLocalPokeApiBySegments(segments, parsedUrl.searchParams, { enforceMaxLimit });
}
