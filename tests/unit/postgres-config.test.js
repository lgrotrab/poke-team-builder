import { describe, expect, it } from "vitest";
import ConnectionParameters from "pg/lib/connection-parameters";
import {
  DEFAULT_LOCAL_DATABASE_URL,
  buildPostgresClientConfig,
  buildPostgresPoolConfig,
  resolveDatabaseUrl,
} from "@/lib/postgres-config";

describe("configuração genérica de PostgreSQL com SSL padrão (lib/postgres-config)", () => {
  it("usa SSL obrigatório por padrão mesmo quando nenhuma variável de ambiente está definida", () => {
    expect(resolveDatabaseUrl({})).toBe(DEFAULT_LOCAL_DATABASE_URL);

    const poolConfig = buildPostgresPoolConfig({});
    expect(poolConfig.ssl).toEqual({ rejectUnauthorized: false });
    expect(poolConfig.max).toBe(10);
    expect(poolConfig.idleTimeoutMillis).toBe(30_000);
    expect(poolConfig.connectionTimeoutMillis).toBe(10_000);

    const parsed = new ConnectionParameters(poolConfig);
    expect(parsed.ssl).toEqual({ rejectUnauthorized: false });
    expect(parsed.host).toBe("127.0.0.1");
    expect(parsed.port).toBe(5432);
    expect(parsed.database).toBe("poke_team_builder");
  });

  it("prioriza DATABASE_URL quando disponível e preserva parâmetros adicionais com SSL ativo", () => {
    const config = buildPostgresClientConfig({
      DATABASE_URL:
        "postgresql://app_user:secret@db.example.com:5432/prod_db?sslmode=require&channel_binding=require",
    });

    expect(config.ssl).toEqual({ rejectUnauthorized: false });
    expect(config.connectionString).toContain("channel_binding=require");
    expect(config.connectionString).not.toContain("sslmode=");

    const parsed = new ConnectionParameters(config);
    expect(parsed.host).toBe("db.example.com");
    expect(parsed.database).toBe("prod_db");
    expect(parsed.user).toBe("app_user");
    expect(parsed.ssl).toEqual({ rejectUnauthorized: false });
  });

  it("monta a conexão a partir de variáveis PG* e POSTGRES_* quando DATABASE_URL não existe", () => {
    const fromPgVars = resolveDatabaseUrl({
      PGHOST: "db.internal",
      PGPORT: "5433",
      PGUSER: "trainer",
      PGPASSWORD: "p@ss/word",
      PGDATABASE: "pokedex",
    });
    expect(fromPgVars).toBe("postgresql://trainer:p%40ss%2Fword@db.internal:5433/pokedex");

    const fromPostgresVars = resolveDatabaseUrl({
      POSTGRES_HOST: "postgres",
      POSTGRES_PORT: "5432",
      POSTGRES_USER: "custom",
      POSTGRES_PASSWORD: "secret",
      POSTGRES_DB: "custom_db",
    });
    expect(fromPostgresVars).toBe("postgresql://custom:secret@postgres:5432/custom_db");
  });

  it("adapta modos de SSL via sslmode, PGSSLMODE, DATABASE_SSL e DATABASE_SSL_REJECT_UNAUTHORIZED", () => {
    const verifyFullUrl = buildPostgresClientConfig({
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/app?sslmode=verify-full",
    });
    expect(verifyFullUrl.ssl).toEqual({ rejectUnauthorized: true });
    expect(new ConnectionParameters(verifyFullUrl).ssl).toEqual({ rejectUnauthorized: true });

    const verifyFullEnv = buildPostgresClientConfig({
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/app",
      PGSSLMODE: "verify-full",
    });
    expect(verifyFullEnv.ssl).toEqual({ rejectUnauthorized: true });

    const strictEnv = buildPostgresClientConfig({
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/app?sslmode=require",
      DATABASE_SSL_REJECT_UNAUTHORIZED: "true",
    });
    expect(strictEnv.ssl).toEqual({ rejectUnauthorized: true });

    const disabledByUrl = buildPostgresClientConfig({
      DATABASE_URL: "postgresql://user:pass@127.0.0.1:5432/app?sslmode=disable",
    });
    expect(disabledByUrl.ssl).toBe(false);
    expect(new ConnectionParameters(disabledByUrl).ssl).toBe(false);

    const disabledByEnv = buildPostgresClientConfig({
      DATABASE_SSL: "false",
    });
    expect(disabledByEnv.ssl).toBe(false);
  });

  it("adapta limites de pool quando variáveis PGPOOL_* estão definidas", () => {
    const poolConfig = buildPostgresPoolConfig({
      DATABASE_URL: "postgresql://user:pass@db.example.com:5432/app",
      PGPOOL_MAX: "5",
      PGPOOL_IDLE_TIMEOUT_MS: "12000",
      PGPOOL_CONNECTION_TIMEOUT_MS: "15000",
    });

    expect(poolConfig.max).toBe(5);
    expect(poolConfig.idleTimeoutMillis).toBe(12_000);
    expect(poolConfig.connectionTimeoutMillis).toBe(15_000);
  });
});
