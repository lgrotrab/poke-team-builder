import { describe, expect, it } from "vitest";
import {
  buildPokedexHref,
  buildPokedexQueryString,
  buildPokemonDetailHref,
  isValidPokemonSlug,
  parsePokedexSearchParams,
  parsePokemonDetailSearchParams,
  sanitizeReturnHref,
} from "@/lib/pokemon-routes";

describe("validação de rotas, filtros e segurança de URLs (lib/pokemon-routes)", () => {
  it("valida slugs de Pokémon contra caracteres inseguros e limite de tamanho", () => {
    expect(isValidPokemonSlug("pikachu")).toBe(true);
    expect(isValidPokemonSlug("tauros-paldea-blaze-breed")).toBe(true);
    expect(isValidPokemonSlug("a".repeat(64))).toBe(true);

    expect(isValidPokemonSlug("")).toBe(false);
    expect(isValidPokemonSlug("a".repeat(65))).toBe(false);
    expect(isValidPokemonSlug("Pikachu")).toBe(false);
    expect(isValidPokemonSlug("pikachu!")).toBe(false);
    expect(isValidPokemonSlug("../etc/passwd")).toBe(false);
    expect(isValidPokemonSlug(null)).toBe(false);
  });

  it("normaliza e serializa filtros da Pokédex omitindo valores padrão", () => {
    const parsedFromUrl = parsePokedexSearchParams(
      new URLSearchParams("search=  charizard  &type=FIRE&generation=1&onlyNew=1&page=3"),
    );
    expect(parsedFromUrl).toEqual({
      search: "charizard",
      type: "fire",
      generation: 1,
      onlyNewInGeneration: true,
      page: 3,
    });

    // onlyNew sem geração deve ser ignorado; parâmetros inválidos voltam ao padrão seguro
    const parsedInvalid = parsePokedexSearchParams({
      search: ["a".repeat(100)],
      type: "tipo-invalido",
      generation: "99",
      onlyNew: "true",
      page: "-2",
    });
    expect(parsedInvalid).toEqual({
      search: "a".repeat(64),
      type: null,
      generation: null,
      onlyNewInGeneration: false,
      page: 1,
    });

    expect(buildPokedexQueryString({})).toBe("");
    expect(buildPokedexHref({ page: 1, onlyNewInGeneration: true })).toBe("/");
    expect(
      buildPokedexHref({
        search: "pikachu",
        type: "electric",
        generation: 1,
        onlyNewInGeneration: true,
        page: 2,
      }),
    ).toBe("/?search=pikachu&type=electric&generation=1&onlyNew=true&page=2");
  });

  it("bloqueia tentativas de open redirect e descarta parâmetros desconhecidos em sanitizeReturnHref", () => {
    const unsafeUrls = [
      "https://evil.com",
      "//evil.com/phishing",
      "/\\evil.com",
      "javascript:alert(1)",
      "/admin?secret=1",
      "",
      null,
    ];

    for (const url of unsafeUrls) {
      expect(sanitizeReturnHref(url)).toEqual({
        href: "/",
        origin: "pokedex",
        hasExplicitOrigin: false,
      });
    }

    expect(sanitizeReturnHref("/team-builder?extra=123")).toEqual({
      href: "/team-builder",
      origin: "team-builder",
      hasExplicitOrigin: true,
    });

    expect(sanitizeReturnHref("/?type=fire&generation=1&paramInvalido=xss&page=2")).toEqual({
      href: "/?type=fire&generation=1&page=2",
      origin: "pokedex",
      hasExplicitOrigin: true,
    });
  });

  it("constrói e interpreta URLs de detalhes preservando aba, geração e origem segura", () => {
    // Aba padrão (overview) e origem "/" limpa não poluem a URL
    expect(buildPokemonDetailHref("pikachu", { tab: "overview", from: "/" })).toBe(
      "/pokemon/pikachu",
    );

    const detailHref = buildPokemonDetailHref("vulpix-alola", {
      tab: "moves",
      generation: 7,
      from: "/?type=ice&generation=7",
    });
    expect(detailHref).toBe(
      "/pokemon/vulpix-alola?tab=moves&gen=7&from=%2F%3Ftype%3Dice%26generation%3D7",
    );

    const parsed = parsePokemonDetailSearchParams(
      new URL(detailHref, "http://localhost").searchParams,
    );
    expect(parsed).toEqual({
      tab: "moves",
      generation: 7,
      returnHref: "/?type=ice&generation=7",
      returnOrigin: "pokedex",
      hasExplicitOrigin: true,
    });

    // Origem /team-builder é preservada; origem maliciosa cai para "/"
    const fromTeamBuilder = buildPokemonDetailHref("charizard", { from: "/team-builder" });
    expect(fromTeamBuilder).toBe("/pokemon/charizard?from=%2Fteam-builder");

    const parsedMalicious = parsePokemonDetailSearchParams({
      tab: "aba-invalida",
      gen: "0",
      from: "//evil.com",
    });
    expect(parsedMalicious).toEqual({
      tab: "overview",
      generation: null,
      returnHref: "/",
      returnOrigin: "pokedex",
      hasExplicitOrigin: false,
    });
  });
});
