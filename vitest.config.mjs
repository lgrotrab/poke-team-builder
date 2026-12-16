import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Configuração oficial do Vitest com atalho "@" para a raiz do projeto
// e separação entre testes unitários rápidos (TDD) e testes E2E com servidor Next.js
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL(".", import.meta.url)),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          environment: "node",
          include: ["tests/unit/**/*.test.js"],
        },
      },
      {
        extends: true,
        test: {
          name: "e2e",
          environment: "node",
          include: ["tests/*.test.js"],
          globalSetup: ["./tests/global-setup.js"],
        },
      },
    ],
  },
});
