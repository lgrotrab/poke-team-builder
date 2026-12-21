#!/usr/bin/env node

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LOCAL_DB_ENV_FILE,
  LOCAL_DB_MANAGED_ENV_KEY,
  buildDockerComposeArgs,
  parseCommandSteps,
  resolveExitCode,
  shouldManageLocalDocker,
} from "../lib/local-db-lifecycle.js";

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CHILD_STOP_TIMEOUT_MS = 5_000;
const HANDLED_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"];

function buildChildEnv(manageDocker) {
  const binDir = path.join(PROJECT_ROOT, "node_modules", ".bin");
  const currentPath = process.env.PATH ?? "";
  const pathEntries = currentPath.split(path.delimiter).filter(Boolean);
  const nextPath = pathEntries.includes(binDir)
    ? currentPath
    : [binDir, currentPath].filter(Boolean).join(path.delimiter);

  const childEnv = {
    ...process.env,
    PATH: nextPath,
  };

  if (manageDocker) {
    childEnv[LOCAL_DB_MANAGED_ENV_KEY] = "1";
  }

  return childEnv;
}

// Executa um processo filho herdando o terminal e permite encerramento controlado por sinal
function runProcess(command, args, env, onSpawn) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: PROJECT_ROOT,
      env,
      stdio: "inherit",
    });

    onSpawn?.(child);

    child.once("error", (error) => {
      onSpawn?.(null);
      reject(error);
    });

    child.once("exit", (code, signal) => {
      onSpawn?.(null);
      resolve({ code, signal });
    });
  });
}

// Encerra o processo filho ativo com segurança quando o usuário interrompe a execução (ex.: Ctrl+C)
function terminateActiveChild(child, signal) {
  if (!child || child.exitCode !== null || child.signalCode !== null) {
    return;
  }

  try {
    child.kill(signal);
  } catch {
    return;
  }

  const forceKillTimer = setTimeout(() => {
    if (child.exitCode === null && child.signalCode === null) {
      try {
        child.kill("SIGKILL");
      } catch {
        // Ignora se o processo já encerrou entre a verificação e o envio do sinal
      }
    }
  }, CHILD_STOP_TIMEOUT_MS);

  forceKillTimer.unref();
  child.once("exit", () => clearTimeout(forceKillTimer));
}

async function runDockerCompose(action, env) {
  const args = buildDockerComposeArgs(action, LOCAL_DB_ENV_FILE);
  const result = await runProcess("docker", args, env);
  if (result.code !== 0) {
    throw new Error(
      `Falha ao executar 'docker ${args.join(" ")}' (código ${resolveExitCode(result.code, result.signal)}).`,
    );
  }
}

async function main() {
  const steps = parseCommandSteps(process.argv.slice(2));
  const manageDocker = shouldManageLocalDocker(process.env);
  const childEnv = buildChildEnv(manageDocker);

  let activeChild = null;
  let receivedSignal = null;
  let dockerCleanupNeeded = false;
  let dockerCleanupPromise = null;

  const stopDockerOnce = () => {
    if (!manageDocker || !dockerCleanupNeeded) {
      return Promise.resolve();
    }
    if (!dockerCleanupPromise) {
      console.log("[db] Encerrando PostgreSQL local (Docker Compose)...");
      dockerCleanupPromise = runDockerCompose("down", process.env).catch((error) => {
        console.error(`[db] Aviso ao encerrar Docker Compose: ${error.message}`);
      });
    }
    return dockerCleanupPromise;
  };

  const handleSignal = (signal) => {
    if (!receivedSignal) {
      receivedSignal = signal;
    }
    terminateActiveChild(activeChild, signal);
  };

  for (const signal of HANDLED_SIGNALS) {
    process.on(signal, handleSignal);
  }

  let finalExitCode = 0;

  try {
    if (manageDocker) {
      console.log("[db] Subindo PostgreSQL local (Docker Compose)...");
      dockerCleanupNeeded = true;
      try {
        await runDockerCompose("up", process.env);
      } catch (error) {
        if (error?.code === "ENOENT") {
          dockerCleanupNeeded = false;
        }
        throw error;
      }
    }

    for (const [command, ...args] of steps) {
      if (receivedSignal) {
        finalExitCode = resolveExitCode(null, receivedSignal);
        break;
      }

      const result = await runProcess(command, args, childEnv, (child) => {
        activeChild = child;
      });

      finalExitCode = resolveExitCode(result.code, result.signal);
      if (finalExitCode !== 0 || receivedSignal) {
        break;
      }
    }
  } catch (error) {
    console.error(`[db] ${error.message}`);
    finalExitCode = receivedSignal ? resolveExitCode(null, receivedSignal) : 1;
  } finally {
    await stopDockerOnce();
    for (const signal of HANDLED_SIGNALS) {
      process.off(signal, handleSignal);
    }
  }

  process.exit(finalExitCode);
}

main();
