import { describe, expect, inject, it } from "vitest";

const baseUrl = inject("baseUrl");

describe("rotas HTTP da aplicação", () => {
  it("retorna status 200 na página inicial", async () => {
    const response = await fetch(`${baseUrl}/`);
    expect(response.status).toBe(200);
  });

  it("retorna status 200 no Team Builder", async () => {
    const response = await fetch(`${baseUrl}/team-builder`);
    expect(response.status).toBe(200);
  });

  it("retorna status 404 para um endereço inexistente", async () => {
    const response = await fetch(`${baseUrl}/endereco-que-nao-existe`);
    expect(response.status).toBe(404);
  });

  it("retorna status 404 para um slug de Pokémon inválido", async () => {
    const response = await fetch(`${baseUrl}/pokemon/SLUG_INVALIDO!`);
    expect(response.status).toBe(404);
  });

  it("retorna status 404 para um slug de Pokémon inexistente", async () => {
    const response = await fetch(`${baseUrl}/pokemon/pokemon-inexistente-xyz`);
    expect(response.status).toBe(404);
  }, 15_000);

  it("retorna status 200 para uma página válida de Pokémon (/pokemon/sparkit)", async () => {
    const response = await fetch(`${baseUrl}/pokemon/sparkit`);
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain("Sparkit");
  }, 20_000);
});
