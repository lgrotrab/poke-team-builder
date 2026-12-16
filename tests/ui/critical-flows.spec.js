import { expect, test } from "@playwright/test";

test.describe("jornadas críticas de interface", () => {
  test("Pokédex → detalhes inline de habilidade/move → adicionar ao time e persistência no Team Builder", async ({
    page,
  }) => {
    await page.goto("/");

    // Filtra por Geração 1, tipo Electric e busca por Pikachu
    await page.locator("#pokedex-generation").selectOption("1");
    await page
      .getByRole("group", { name: "Filtro de tipagem Pokémon" })
      .getByRole("button", { name: "Electric", exact: true })
      .click();
    await page.locator("#pokedex-search").fill("pikachu");

    const pikachuCardLink = page.getByRole("link", { name: /Pikachu/i }).first();
    await expect(pikachuCardLink).toBeVisible();
    await pikachuCardLink.click();

    await expect(page).toHaveURL(/\/pokemon\/pikachu/);
    await expect(page.getByRole("heading", { level: 1, name: "Pikachu" })).toBeVisible();

    // Expande uma habilidade inline na página dedicada
    const staticButton = page.getByRole("button", { name: /Static/i }).first();
    await staticButton.click();
    await expect(staticButton).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByText(/paralyze|contato|contact/i).first()).toBeVisible();

    // Abre a aba Moves, filtra por Thunderbolt e expande os detalhes inline
    await page.getByRole("tab", { name: "Moves" }).click();
    await page.getByPlaceholder(/Buscar move/i).fill("Thunderbolt");
    const thunderboltButton = page
      .getByRole("button", { name: /Expandir detalhes do move Thunderbolt/i })
      .first();
    await thunderboltButton.click();
    await expect(page.getByText("90").first()).toBeVisible();

    // Envia Pikachu direto para o time e segue para o Team Builder
    await page.getByRole("button", { name: "Adicionar ao Time" }).click();
    await expect(page.getByText(/Adicionado ao Slot \d+ do time!/i)).toBeVisible();
    await page.getByRole("link", { name: "Abrir Team Builder" }).click();

    await expect(page).toHaveURL(/\/team-builder/);
    // Confirma que Pikachu chegou no time como seleção manual travada
    const pikachuSlot = page.locator("article").filter({ hasText: "Pikachu" }).first();
    await expect(pikachuSlot).toBeVisible();
    await expect(pikachuSlot).toContainText("Seleção manual");
    await expect(pikachuSlot.getByRole("button", { name: /Destravar slot/i })).toBeVisible();

    // Trava mais um slot livre e pede uma Nova Variação
    const firstUnlockedLockBtn = page.getByRole("button", { name: /^Travar slot \d+$/ }).first();
    const lockLabel = await firstUnlockedLockBtn.getAttribute("aria-label");
    const lockedSlotNumber = lockLabel?.match(/\d+/)?.[0];
    await firstUnlockedLockBtn.click();
    await expect(
      page.getByRole("button", { name: `Destravar slot ${lockedSlotNumber}` }),
    ).toBeVisible();

    const variationButton = page.getByRole("button", { name: "Nova Variação" });
    await variationButton.click();
    await expect(variationButton).toBeEnabled();

    // Recarrega a página e confirma restauração do localStorage (Pikachu + trava extra)
    await page.reload();
    await expect(page.locator("article").filter({ hasText: "Pikachu" }).first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: `Destravar slot ${lockedSlotNumber}` }),
    ).toBeVisible();
  });

  test("Team Builder: seleção manual pelo Picker + overlays de habilidade e move no modal rápido", async ({
    page,
  }) => {
    await page.goto("/team-builder");

    // Aguarda os 6 slots carregarem
    await expect(
      page.getByRole("button", { name: /Gerar Time Otimizado|Otimizar Slots Livres/i }),
    ).toBeEnabled();
    await expect(page.getByText("Slot 4 •")).toBeVisible();

    // Abre o seletor manual (Picker) no Slot 4
    await page
      .getByRole("button", { name: "Escolher manualmente outro Pokémon para o slot 4" })
      .click();
    const pickerDialog = page.getByRole("dialog", { name: /Escolher Pokémon — Slot 4/i });
    await expect(pickerDialog).toBeVisible();

    // Busca Gengar e seleciona no Picker
    await pickerDialog.getByLabel("Buscar Pokémon elegível por nome ou número").fill("Gengar");
    const gengarOption = pickerDialog.getByRole("button", { name: /Gengar/i }).first();
    await expect(gengarOption).toBeVisible();
    await gengarOption.click();

    // Modal fecha e Slot 4 passa a exibir Gengar travado como Seleção manual
    await expect(pickerDialog).toBeHidden();
    const slot4Card = page.locator("article").filter({ hasText: "Slot 4 • Seleção manual" });
    await expect(slot4Card).toContainText("Gengar");
    await expect(slot4Card.getByRole("button", { name: "Destravar slot 4" })).toBeVisible();

    // Abre o modal rápido de detalhes de Gengar e testa overlays de habilidade e move
    await slot4Card.getByRole("button", { name: "Inspecionar detalhes rápidos de Gengar" }).click();
    const detailDialog = page.getByRole("dialog").first();
    await expect(detailDialog).toBeVisible();

    await detailDialog
      .getByRole("button", { name: /Ver detalhes da habilidade/i })
      .first()
      .click();
    const abilityOverlay = detailDialog.getByRole("dialog");
    await expect(abilityOverlay).toBeVisible();
    await expect(abilityOverlay).toContainText("Detalhes da Habilidade");
    await abilityOverlay.getByRole("button", { name: "Fechar detalhes da habilidade" }).click();
    await expect(abilityOverlay).toBeHidden();

    await detailDialog.getByRole("tab", { name: "Moves" }).click();
    await detailDialog
      .getByRole("button", { name: /Ver detalhes do move/i })
      .first()
      .click();
    const moveOverlay = detailDialog.getByRole("dialog");
    await expect(moveOverlay).toBeVisible();
    await expect(moveOverlay).toContainText("Detalhes do Move");
    await moveOverlay.getByRole("button", { name: "Fechar detalhes do move" }).click();
    await expect(moveOverlay).toBeHidden();
  });

  test("Navegação segura: 404 amigável e retorno da página de detalhes preservando filtros", async ({
    page,
  }) => {
    const missingResponse = await page.goto("/pokemon/pokemon-inexistente-ui-test");
    expect(missingResponse?.status()).toBe(404);
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: /Página não encontrada|Pokémon não encontrado/i,
      }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Voltar para a Pokédex" }).click();
    await expect(page).toHaveURL(/\/$/);

    // Entra com filtros na Pokédex, abre Charizard e volta mantendo os filtros intactos
    await page.goto("/?type=fire&generation=1");
    const charizardLink = page.getByRole("link", { name: /Charizard/i }).first();
    await expect(charizardLink).toBeVisible();
    await charizardLink.click();

    await expect(page).toHaveURL(/\/pokemon\/charizard/);
    const backLink = page.getByRole("link", { name: "Voltar para a Pokédex" });
    await expect(backLink).toHaveAttribute("href", "/?type=fire&generation=1");

    await backLink.click();
    await expect(page).toHaveURL(/\/\?type=fire&generation=1/);
    await expect(page.locator("#pokedex-generation")).toHaveValue("1");
    await expect(
      page
        .getByRole("group", { name: "Filtro de tipagem Pokémon" })
        .getByRole("button", { name: "Fire", exact: true }),
    ).toHaveAttribute("aria-pressed", "true");
  });
});
