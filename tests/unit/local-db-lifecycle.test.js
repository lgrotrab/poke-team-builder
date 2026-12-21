import { describe, expect, it } from "vitest";
import {
  LOCAL_DB_ENV_FILE,
  LOCAL_DB_MANAGED_ENV_KEY,
  buildDockerComposeArgs,
  isLocalDatabaseHost,
  isTruthyEnvFlag,
  parseCommandSteps,
  resolveExitCode,
  shouldManageLocalDocker,
} from "@/lib/local-db-lifecycle";

describe("ciclo de vida automático do Docker local (lib/local-db-lifecycle)", () => {
  it("reconhece corretamente flags booleanas em variáveis de ambiente", () => {
    expect(isTruthyEnvFlag("1")).toBe(true);
    expect(isTruthyEnvFlag("true")).toBe(true);
    expect(isTruthyEnvFlag("TRUE")).toBe(true);
    expect(isTruthyEnvFlag(" yes ")).toBe(true);
    expect(isTruthyEnvFlag("on")).toBe(true);

    expect(isTruthyEnvFlag(undefined)).toBe(false);
    expect(isTruthyEnvFlag(null)).toBe(false);
    expect(isTruthyEnvFlag("")).toBe(false);
    expect(isTruthyEnvFlag("0")).toBe(false);
    expect(isTruthyEnvFlag("false")).toBe(false);
    expect(isTruthyEnvFlag("no")).toBe(false);
    expect(isTruthyEnvFlag("off")).toBe(false);
  });

  it("identifica hosts locais de banco de dados", () => {
    expect(isLocalDatabaseHost("127.0.0.1")).toBe(true);
    expect(isLocalDatabaseHost("localhost")).toBe(true);
    expect(isLocalDatabaseHost("LOCALHOST")).toBe(true);
    expect(isLocalDatabaseHost("::1")).toBe(true);
    expect(isLocalDatabaseHost("[::1]")).toBe(true);

    expect(isLocalDatabaseHost("db.example.com")).toBe(false);
    expect(isLocalDatabaseHost("10.0.0.12")).toBe(false);
    expect(isLocalDatabaseHost("")).toBe(false);
  });

  it("gerencia Docker localmente por padrão e pula no CI, em banco externo ou quando já gerenciado", () => {
    expect(shouldManageLocalDocker({})).toBe(true);
    expect(
      shouldManageLocalDocker({
        DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5432/poke_team_builder",
      }),
    ).toBe(true);
    expect(
      shouldManageLocalDocker({
        DATABASE_URL: "postgresql://postgres:postgres@localhost:5432/poke_team_builder",
      }),
    ).toBe(true);

    expect(shouldManageLocalDocker({ CI: "true" })).toBe(false);
    expect(shouldManageLocalDocker({ CI: "1" })).toBe(false);
    expect(shouldManageLocalDocker({ SKIP_LOCAL_DB_DOCKER: "1" })).toBe(false);
    expect(shouldManageLocalDocker({ SKIP_LOCAL_DB_DOCKER: "true" })).toBe(false);
    expect(shouldManageLocalDocker({ [LOCAL_DB_MANAGED_ENV_KEY]: "1" })).toBe(false);
    expect(
      shouldManageLocalDocker({
        DATABASE_URL: "postgresql://user:pass@ep-cool-db.neon.tech:5432/prod?sslmode=require",
      }),
    ).toBe(false);
    expect(shouldManageLocalDocker({ PGHOST: "postgres.internal" })).toBe(false);
  });

  it("monta os argumentos do docker compose para subir e encerrar o banco", () => {
    expect(buildDockerComposeArgs("up")).toEqual([
      "compose",
      "--env-file",
      LOCAL_DB_ENV_FILE,
      "up",
      "-d",
      "--wait",
    ]);
    expect(buildDockerComposeArgs("down")).toEqual([
      "compose",
      "--env-file",
      LOCAL_DB_ENV_FILE,
      "down",
    ]);
    expect(buildDockerComposeArgs("up", ".env.custom")).toEqual([
      "compose",
      "--env-file",
      ".env.custom",
      "up",
      "-d",
      "--wait",
    ]);
    expect(() => buildDockerComposeArgs("restart")).toThrow(/inválida/i);
  });

  it("interpreta um ou mais comandos sequenciais separados por --then", () => {
    expect(parseCommandSteps(["--", "next", "dev"])).toEqual([["next", "dev"]]);
    expect(parseCommandSteps(["next", "dev", "-p", "3001"])).toEqual([
      ["next", "dev", "-p", "3001"],
    ]);
    expect(parseCommandSteps(["--", "next", "build", "--then", "vitest", "run"])).toEqual([
      ["next", "build"],
      ["vitest", "run"],
    ]);
    expect(
      parseCommandSteps(["--", "next", "build", "--then", "playwright", "test", "--headed"]),
    ).toEqual([
      ["next", "build"],
      ["playwright", "test", "--headed"],
    ]);

    expect(() => parseCommandSteps([])).toThrow(/comando/i);
    expect(() => parseCommandSteps(["--"])).toThrow(/comando/i);
    expect(() => parseCommandSteps(["--", "--then", "vitest"])).toThrow(/vazi[ao]/i);
    expect(() => parseCommandSteps(["--", "next", "build", "--then"])).toThrow(/vazi[ao]/i);
  });

  it("calcula corretamente o código de saída a partir de código numérico ou sinal", () => {
    expect(resolveExitCode(0, null)).toBe(0);
    expect(resolveExitCode(1, null)).toBe(1);
    expect(resolveExitCode(null, "SIGINT")).toBe(130);
    expect(resolveExitCode(null, "SIGTERM")).toBe(143);
    expect(resolveExitCode(null, "SIGHUP")).toBe(129);
    expect(resolveExitCode(null, "SIGKILL")).toBe(1);
  });
});
