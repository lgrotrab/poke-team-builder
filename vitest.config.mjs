import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Configuração oficial do Vitest com atalho "@" para a raiz do projeto
// e ciclo de vida automático do servidor Next.js durante os testes
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.js"],
  },
});
