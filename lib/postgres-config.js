const DEFAULT_PG_HOST = "127.0.0.1";
const DEFAULT_PG_PORT = "5432";
const DEFAULT_PG_USER = "postgres";
const DEFAULT_PG_PASSWORD = "postgres";
const DEFAULT_PG_DATABASE = "poke_team_builder";

const DEFAULT_POOL_MAX = 10;
const DEFAULT_POOL_IDLE_TIMEOUT_MS = 30_000;
const DEFAULT_POOL_CONNECTION_TIMEOUT_MS = 10_000;

export const DEFAULT_LOCAL_DATABASE_URL = `postgresql://${DEFAULT_PG_USER}:${DEFAULT_PG_PASSWORD}@${DEFAULT_PG_HOST}:${DEFAULT_PG_PORT}/${DEFAULT_PG_DATABASE}`;

function readEnvString(env, ...keys) {
  for (const key of keys) {
    const value = env?.[key];
    if (typeof value === "string" && value.trim().length > 0) {
      return value.trim();
    }
  }
  return null;
}

function readPositiveIntEnv(env, key, fallback) {
  const raw = readEnvString(env, key);
  if (!raw || !/^\d+$/.test(raw)) {
    return fallback;
  }
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

// Monta a string de conexão priorizando DATABASE_URL e adaptando variáveis PG*/POSTGRES_* quando existirem
export function resolveDatabaseUrl(env = process.env) {
  const configuredUrl = readEnvString(env, "DATABASE_URL");
  if (configuredUrl) {
    return configuredUrl;
  }

  const host = readEnvString(env, "PGHOST", "POSTGRES_HOST") ?? DEFAULT_PG_HOST;
  const port = readEnvString(env, "PGPORT", "POSTGRES_PORT") ?? DEFAULT_PG_PORT;
  const user = readEnvString(env, "PGUSER", "POSTGRES_USER") ?? DEFAULT_PG_USER;
  const password = readEnvString(env, "PGPASSWORD", "POSTGRES_PASSWORD") ?? DEFAULT_PG_PASSWORD;
  const database = readEnvString(env, "PGDATABASE", "POSTGRES_DB") ?? DEFAULT_PG_DATABASE;

  const encodedUser = encodeURIComponent(user);
  const encodedPassword = encodeURIComponent(password);
  const encodedDatabase = encodeURIComponent(database);
  const formattedHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;

  return `postgresql://${encodedUser}:${encodedPassword}@${formattedHost}:${port}/${encodedDatabase}`;
}

function resolveSslOption(sslMode, env) {
  const normalizedMode = (sslMode ?? "").trim().toLowerCase();

  if (normalizedMode === "disable" || normalizedMode === "false") {
    return false;
  }

  const rejectUnauthorizedEnv = readEnvString(
    env,
    "DATABASE_SSL_REJECT_UNAUTHORIZED",
  )?.toLowerCase();
  const sslCa = readEnvString(env, "DATABASE_SSL_CA");

  let rejectUnauthorized;
  if (rejectUnauthorizedEnv === "true") {
    rejectUnauthorized = true;
  } else if (rejectUnauthorizedEnv === "false") {
    rejectUnauthorized = false;
  } else if (normalizedMode === "verify-full" || normalizedMode === "verify-ca" || sslCa) {
    rejectUnauthorized = true;
  } else {
    // Segue a semântica padrão de sslmode=require do PostgreSQL (criptografia TLS obrigatória,
    // compatível tanto com certificados públicos quanto com certificados autoassinados locais)
    rejectUnauthorized = false;
  }

  const sslConfig = { rejectUnauthorized };
  if (sslCa) {
    sslConfig.ca = sslCa;
  }
  return sslConfig;
}

// Monta a configuração de conexão do pg com SSL habilitado por padrão em todo o sistema
export function buildPostgresClientConfig(env = process.env) {
  const rawUrl = resolveDatabaseUrl(env);
  const envSslMode = readEnvString(env, "PGSSLMODE", "DATABASE_SSL");

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      connectionString: rawUrl,
      ssl: resolveSslOption(envSslMode ?? "require", env),
    };
  }

  const urlSslMode = parsedUrl.searchParams.get("sslmode")?.trim() ?? null;
  const hasCertFilesInUrl =
    parsedUrl.searchParams.has("sslcert") ||
    parsedUrl.searchParams.has("sslkey") ||
    parsedUrl.searchParams.has("sslrootcert");

  // Se a URL já traz arquivos de certificado explícitos (sslcert/sslkey/sslrootcert), delega o SSL ao pg
  if (hasCertFilesInUrl) {
    return { connectionString: parsedUrl.toString() };
  }

  const effectiveSslMode = urlSslMode || envSslMode || "require";
  const ssl = resolveSslOption(effectiveSslMode, env);

  // Remove sslmode da URL para evitar que pg-connection-string sobrescreva config.ssl ou emita avisos
  parsedUrl.searchParams.delete("sslmode");

  return {
    connectionString: parsedUrl.toString(),
    ssl,
  };
}

// Monta a configuração do Pool do pg respeitando limites opcionais via variáveis de ambiente
export function buildPostgresPoolConfig(env = process.env) {
  const clientConfig = buildPostgresClientConfig(env);

  return {
    ...clientConfig,
    max: readPositiveIntEnv(env, "PGPOOL_MAX", DEFAULT_POOL_MAX),
    idleTimeoutMillis: readPositiveIntEnv(
      env,
      "PGPOOL_IDLE_TIMEOUT_MS",
      DEFAULT_POOL_IDLE_TIMEOUT_MS,
    ),
    connectionTimeoutMillis: readPositiveIntEnv(
      env,
      "PGPOOL_CONNECTION_TIMEOUT_MS",
      DEFAULT_POOL_CONNECTION_TIMEOUT_MS,
    ),
  };
}
