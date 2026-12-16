import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import vitest from "@vitest/eslint-plugin";

// Combina as regras recomendadas do Next.js, do Vitest nos arquivos de teste e a desativação de conflitos do Prettier
const eslintConfig = defineConfig([
  ...nextVitals,
  {
    files: ["tests/*.test.js", "tests/unit/**/*.test.js"],
    ...vitest.configs.recommended,
  },
  eslintConfigPrettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    ".agents/**",
    "data/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
