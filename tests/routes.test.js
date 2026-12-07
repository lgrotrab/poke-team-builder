import { describe, expect, inject, it } from "vitest";

const baseUrl = inject("baseUrl");

describe("rotas HTTP da aplicação", () => {
  it("retorna status 200 na página inicial", async () => {
    const response = await fetch(`${baseUrl}/`);
    expect(response.status).toBe(200);
  });

  it("retorna status 404 para um endereço inexistente", async () => {
    const response = await fetch(`${baseUrl}/endereco-que-nao-existe`);
    expect(response.status).toBe(404);
  });
});
