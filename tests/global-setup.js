import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";

const HOST = "127.0.0.1";
const SERVER_START_TIMEOUT_MS = 30_000;
const SERVER_STOP_TIMEOUT_MS = 5_000;
const POLL_INTERVAL_MS = 250;

// Encontra uma porta livre no computador para evitar conflito com outro servidor em execução
function getAvailablePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.unref();
    probe.on("error", reject);
    probe.listen(0, HOST, () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 3000;
      probe.close(() => resolve(port));
    });
  });
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Encerra o processo do Next.js com segurança, garantindo que não fique rodando em segundo plano
async function stopServer(serverProcess) {
  if (!serverProcess || serverProcess.exitCode !== null || serverProcess.killed) {
    return;
  }

  await new Promise((resolve) => {
    const forceKillTimer = setTimeout(() => {
      if (serverProcess.exitCode === null) {
        serverProcess.kill("SIGKILL");
      }
    }, SERVER_STOP_TIMEOUT_MS);

    serverProcess.once("exit", () => {
      clearTimeout(forceKillTimer);
      resolve();
    });

    serverProcess.kill("SIGTERM");
  });
}

// Aguarda o servidor responder requisições HTTP antes de liberar a execução dos testes
async function waitForServerReady(baseUrl, serverProcess, getStderr) {
  const deadline = Date.now() + SERVER_START_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (serverProcess.exitCode !== null) {
      throw new Error(
        `O servidor Next.js encerrou antes de ficar pronto (código ${serverProcess.exitCode}).\n${getStderr()}`,
      );
    }

    try {
      await fetch(baseUrl, { redirect: "manual" });
      return;
    } catch {
      await delay(POLL_INTERVAL_MS);
    }
  }

  throw new Error(
    `Tempo limite excedido ao iniciar o servidor Next.js em ${baseUrl}.\n${getStderr()}`,
  );
}

// Sobe o servidor de produção do Next.js antes dos testes e desliga ao final
export default async function setup(project) {
  const port = await getAvailablePort();
  const baseUrl = `http://${HOST}:${port}`;
  const nextBin = path.resolve("node_modules/next/dist/bin/next");

  let stderrOutput = "";
  const serverProcess = spawn(
    process.execPath,
    [nextBin, "start", "-H", HOST, "-p", String(port)],
    {
      env: { ...process.env, NODE_ENV: "production" },
      stdio: ["ignore", "ignore", "pipe"],
    },
  );

  serverProcess.stderr?.on("data", (chunk) => {
    stderrOutput += chunk.toString();
  });

  try {
    await waitForServerReady(baseUrl, serverProcess, () => stderrOutput);
  } catch (error) {
    await stopServer(serverProcess);
    throw error;
  }

  project.provide("baseUrl", baseUrl);

  return async () => {
    await stopServer(serverProcess);
  };
}
