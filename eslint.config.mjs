import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import eslintConfigPrettier from "eslint-config-prettier/flat";

// Combina as regras recomendadas do Next.js com a desativação de conflitos do Prettier
const eslintConfig = defineConfig([
  ...nextVitals,
  eslintConfigPrettier,
  globalIgnores([".next/**", "out/**", "build/**", ".agents/**", "data/**"]),
]);

export default eslintConfig;
