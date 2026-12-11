import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import vitest from "@vitest/eslint-plugin";

// Combina as regras recomendadas do Next.js, do Vitest nos arquivos de teste e a desativação de conflitos do Prettier
const eslintConfig = defineConfig([
  ...nextVitals,
  {
    files: ["**/*.{test,spec}.{js,jsx,mjs,cjs}"],
    ...vitest.configs.recommended,
  },
  eslintConfigPrettier,
  globalIgnores([".next/**", "out/**", "build/**", ".agents/**", "data/**"]),
]);

export default eslintConfig;
