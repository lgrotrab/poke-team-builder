import { expect, test } from "@playwright/test";

// Arquivo temporário com erro proposital para validar a falha do job Playwright no CI
test("erro proposital para validação do check de Playwright no CI", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("ERRO_PROPOSITAL_CI_PLAYWRIGHT")).toBeVisible({ timeout: 2_000 });
});
