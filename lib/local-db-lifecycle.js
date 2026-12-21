import { resolveDatabaseUrl } from "./postgres-config.js";

export const LOCAL_DB_ENV_FILE = ".env.development";
export const LOCAL_DB_MANAGED_ENV_KEY = "LOCAL_DB_MANAGED_BY_PARENT";

const TRUTHY_FLAGS = new Set(["1", "true", "yes", "on"]);
const LOCAL_DATABASE_HOSTS = new Set(["127.0.0.1", "localhost", "::1", "[::1]"]);
const SIGNAL_EXIT_CODES = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGTERM: 143,
};

// Interpreta variáveis de ambiente usadas como chave liga/desliga (1, true, yes, on)
export function isTruthyEnvFlag(value) {
  if (typeof value !== "string") {
    return false;
  }
  return TRUTHY_FLAGS.has(value.trim().toLowerCase());
}

// Verifica se o endereço do PostgreSQL aponta para a máquina local
export function isLocalDatabaseHost(hostname) {
  if (typeof hostname !== "string") {
    return false;
  }
  return LOCAL_DATABASE_HOSTS.has(hostname.trim().toLowerCase());
}

// Decide se o wrapper deve subir e encerrar o PostgreSQL local via Docker Compose
export function shouldManageLocalDocker(env = process.env) {
  if (
    isTruthyEnvFlag(env?.CI) ||
    isTruthyEnvFlag(env?.SKIP_LOCAL_DB_DOCKER) ||
    isTruthyEnvFlag(env?.[LOCAL_DB_MANAGED_ENV_KEY])
  ) {
    return false;
  }

  const databaseUrl = resolveDatabaseUrl(env);
  try {
    const parsedUrl = new URL(databaseUrl);
    return isLocalDatabaseHost(parsedUrl.hostname);
  } catch {
    return false;
  }
}

// Monta os argumentos do Docker Compose com o arquivo de ambiente local padrão
export function buildDockerComposeArgs(action, envFile = LOCAL_DB_ENV_FILE) {
  if (action === "up") {
    return ["compose", "--env-file", envFile, "up", "-d", "--wait"];
  }
  if (action === "down") {
    return ["compose", "--env-file", envFile, "down"];
  }
  throw new Error(`Ação de Docker Compose inválida: ${action}`);
}

// Divide os argumentos recebidos em uma ou mais etapas de comando separadas por --then
export function parseCommandSteps(argv) {
  const rawArgs = Array.isArray(argv) ? [...argv] : [];
  if (rawArgs[0] === "--") {
    rawArgs.shift();
  }

  if (rawArgs.length === 0) {
    throw new Error("Informe o comando a executar após '--'.");
  }

  const steps = [];
  let currentStep = [];

  for (const arg of rawArgs) {
    if (arg === "--then") {
      if (currentStep.length === 0) {
        throw new Error("Etapa de comando vazia antes de '--then'.");
      }
      steps.push(currentStep);
      currentStep = [];
    } else {
      currentStep.push(arg);
    }
  }

  if (currentStep.length === 0) {
    throw new Error("Etapa de comando vazia após '--then'.");
  }
  steps.push(currentStep);

  return steps;
}

// Converte código numérico ou sinal de encerramento no código de saída padrão do processo
export function resolveExitCode(code, signal) {
  if (typeof code === "number") {
    return code;
  }
  if (signal && Object.hasOwn(SIGNAL_EXIT_CODES, signal)) {
    return SIGNAL_EXIT_CODES[signal];
  }
  return 1;
}
