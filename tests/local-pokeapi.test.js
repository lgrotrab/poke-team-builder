import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, inject, it } from "vitest";
import {
  MAX_HTTP_PAGE_LIMIT,
  closeLocalPokeApiDb,
  getLocalAllResourceItems,
  getLocalSyncMetadata,
  resolveLocalPokeApiPath,
} from "@/lib/pokeapi-db";

const baseUrl = inject("baseUrl");

afterAll(async () => {
  await closeLocalPokeApiDb();
});

describe("camada de leitura PostgreSQL (lib/pokeapi-db)", () => {
  it("expõe os metadados reais migrados para o PostgreSQL", async () => {
    const metadata = await getLocalSyncMetadata();
    expect(metadata.schema_version).toBe("2");
    expect(metadata.compression).toBe("jsonb-lz4");
    expect(metadata.language_filter).toBe("en");
    expect(Number(metadata.resource_count)).toBe(51);
    expect(Number(metadata.record_count)).toBeGreaterThan(14_000);
    expect(Number(metadata.subresource_count)).toBeGreaterThan(1_000);
  });

  it("carrega o catálogo completo sem truncamento do limite HTTP", async () => {
    const allPokemon = await getLocalAllResourceItems("pokemon");
    expect(allPokemon.count).toBe(allPokemon.results.length);
    expect(allPokemon.results.length).toBeGreaterThan(1_300);
    expect(allPokemon.results[0]).toEqual({
      name: "bulbasaur",
      url: "/api/data/pokemon/1/",
    });
  });

  it("resolve endpoints relativos e URLs já reescritas diretamente no PostgreSQL", async () => {
    const [fromRelative, fromRewritten, fromSlug, encounters, fullQuery] = await Promise.all([
      resolveLocalPokeApiPath("/pokemon/25"),
      resolveLocalPokeApiPath("/api/data/pokemon/25/"),
      resolveLocalPokeApiPath("/pokemon/pikachu"),
      resolveLocalPokeApiPath("/api/data/pokemon/25/encounters"),
      resolveLocalPokeApiPath("/pokemon?limit=1500&offset=0"),
    ]);

    expect(fromRelative.id).toBe(25);
    expect(fromRelative.name).toBe("pikachu");
    expect(fromRewritten).toEqual(fromRelative);
    expect(fromSlug).toEqual(fromRelative);
    expect(Array.isArray(encounters)).toBe(true);
    expect(fullQuery.results.length).toBeGreaterThan(1_300);
  });

  it("resolve slug duplicado de item de forma determinística pelo menor ID", async () => {
    const [bySlug, byHigherId] = await Promise.all([
      resolveLocalPokeApiPath("/item/roseli-berry"),
      resolveLocalPokeApiPath("/item/2279"),
    ]);

    expect(bySlug.id).toBe(723);
    expect(bySlug.name).toBe("roseli-berry");
    expect(byHigherId.id).toBe(2279);
    expect(byHigherId.name).toBe("roseli-berry");
  });
});

describe("API espelho local /api/data no PostgreSQL (sem mocks)", () => {
  it("retorna o diretório raiz com os 51 recursos e Cache-Control adequado", async () => {
    const response = await fetch(`${baseUrl}/api/data`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");

    const data = await response.json();
    expect(Object.keys(data)).toHaveLength(51);
    expect(data.pokemon).toBe("/api/data/pokemon/");
    expect(data["evolution-chain"]).toBe("/api/data/evolution-chain/");
    expect(data.meta).toBe("/api/data/meta/");
  });

  it("pagina listagens ordenadas por ID com count, next e previous coerentes", async () => {
    const firstPageResponse = await fetch(`${baseUrl}/api/data/pokemon`);
    expect(firstPageResponse.status).toBe(200);
    const firstPage = await firstPageResponse.json();

    expect(firstPage.count).toBeGreaterThan(1_300);
    expect(firstPage.results).toHaveLength(20);
    expect(firstPage.previous).toBeNull();
    expect(firstPage.next).toBe("/api/data/pokemon?offset=20&limit=20");
    expect(firstPage.results[0]).toEqual({ name: "bulbasaur", url: "/api/data/pokemon/1/" });

    const middleResponse = await fetch(`${baseUrl}/api/data/pokemon?limit=10&offset=15`);
    expect(middleResponse.status).toBe(200);
    const middlePage = await middleResponse.json();
    expect(middlePage.results).toHaveLength(10);
    expect(middlePage.previous).toBe("/api/data/pokemon?offset=5&limit=10");
    expect(middlePage.next).toBe("/api/data/pokemon?offset=25&limit=10");

    const partialPrevResponse = await fetch(`${baseUrl}/api/data/pokemon?limit=20&offset=10`);
    expect(partialPrevResponse.status).toBe(200);
    const partialPrev = await partialPrevResponse.json();
    expect(partialPrev.previous).toBe("/api/data/pokemon?offset=0&limit=10");
  });

  it("aplica teto máximo seguro para limit na paginação HTTP", async () => {
    const response = await fetch(`${baseUrl}/api/data/pokemon?limit=9999&offset=0`);
    expect(response.status).toBe(200);
    const data = await response.json();

    expect(data.results).toHaveLength(MAX_HTTP_PAGE_LIMIT);
    expect(data.next).toBe(
      `/api/data/pokemon?offset=${MAX_HTTP_PAGE_LIMIT}&limit=${MAX_HTTP_PAGE_LIMIT}`,
    );
  });

  it("atende consultas por ID, por slug e sub-recursos sem URLs externas", async () => {
    const [byIdRes, bySlugRes, encByIdRes, encBySlugRes] = await Promise.all([
      fetch(`${baseUrl}/api/data/pokemon/25`),
      fetch(`${baseUrl}/api/data/pokemon/pikachu`),
      fetch(`${baseUrl}/api/data/pokemon/25/encounters`),
      fetch(`${baseUrl}/api/data/pokemon/pikachu/encounters`),
    ]);

    expect(byIdRes.status).toBe(200);
    expect(bySlugRes.status).toBe(200);
    expect(encByIdRes.status).toBe(200);
    expect(encBySlugRes.status).toBe(200);

    const [byId, bySlug, encById, encBySlug] = await Promise.all([
      byIdRes.json(),
      bySlugRes.json(),
      encByIdRes.json(),
      encBySlugRes.json(),
    ]);

    expect(byId).toEqual(bySlug);
    expect(byId.species.url).toBe("/api/data/pokemon-species/25/");
    expect(byId.location_area_encounters).toBe("/api/data/pokemon/25/encounters");
    expect(byId.sprites.other["official-artwork"].front_default).toBe(
      "/sprites/official-artwork/25.webp",
    );
    expect(byId.sprites.front_default).toBe("/sprites/front-default/25.webp");
    expect(byId.sprites.front_shiny).toBeNull();
    expect(JSON.stringify(byId)).not.toContain("pokeapi.co");
    expect(JSON.stringify(byId)).not.toContain("raw.githubusercontent.com");

    expect(encById).toEqual(encBySlug);
    expect(Array.isArray(encById)).toBe(true);
    expect(encById.length).toBeGreaterThan(0);
    expect(encById[0].location_area.url).toMatch(/^\/api\/data\/location-area\/\d+\/$/);
  });

  it("atende recursos sem campo name/slug, IDs negativos e recurso singleton meta", async () => {
    const [chainListRes, chainRes, machineRes, charRes, negativeAilmentRes, metaRes] =
      await Promise.all([
        fetch(`${baseUrl}/api/data/evolution-chain?limit=3&offset=0`),
        fetch(`${baseUrl}/api/data/evolution-chain/10`),
        fetch(`${baseUrl}/api/data/machine/1`),
        fetch(`${baseUrl}/api/data/characteristic/1`),
        fetch(`${baseUrl}/api/data/move-ailment/-1`),
        fetch(`${baseUrl}/api/data/meta`),
      ]);

    expect(chainListRes.status).toBe(200);
    expect(chainRes.status).toBe(200);
    expect(machineRes.status).toBe(200);
    expect(charRes.status).toBe(200);
    expect(negativeAilmentRes.status).toBe(200);
    expect(metaRes.status).toBe(200);

    const [chainList, chain, machine, characteristic, negativeAilment, meta] = await Promise.all([
      chainListRes.json(),
      chainRes.json(),
      machineRes.json(),
      charRes.json(),
      negativeAilmentRes.json(),
      metaRes.json(),
    ]);

    expect(chainList.results[0]).toEqual({ url: "/api/data/evolution-chain/1/" });
    expect("name" in chainList.results[0]).toBe(false);
    expect(chain.id).toBe(10);
    expect(chain.chain.species.url).toMatch(/^\/api\/data\/pokemon-species\/\d+\/$/);
    expect(machine.id).toBe(1);
    expect(characteristic.id).toBe(1);
    expect(negativeAilment.id).toBe(-1);
    expect(negativeAilment.name).toBe("unknown");
    expect(typeof meta.hash).toBe("string");
  });

  it("retorna respostas 400 padronizadas para parâmetros e segmentos inválidos", async () => {
    const badUrls = [
      "/api/data/pokemon?limit=abc",
      "/api/data/pokemon?limit=0",
      "/api/data/pokemon?limit=-5",
      "/api/data/pokemon?offset=-1",
      "/api/data/pokemon?offset=xyz",
      "/api/data/RECURSO_INVALIDO!",
      "/api/data/pokemon/SLUG_INVALIDO!",
    ];

    const responses = await Promise.all(badUrls.map((url) => fetch(`${baseUrl}${url}`)));
    for (const response of responses) {
      expect(response.status).toBe(400);
      expect(response.headers.get("cache-control")).toBe("no-store");
      const body = await response.json();
      expect(body.status).toBe(400);
      expect(typeof body.error).toBe("string");
      expect(typeof body.path).toBe("string");
    }
  });

  it("retorna respostas 404 padronizadas para recursos, registros e sub-recursos inexistentes", async () => {
    const missingUrls = [
      "/api/data/recurso-inexistente",
      "/api/data/pokemon/999999",
      "/api/data/pokemon/pokemon-inexistente-xyz",
      "/api/data/pokemon/25/subrecurso-inexistente",
      "/api/data/pokemon/pokemon-inexistente-xyz/encounters",
      "/api/data/pokemon/25/encounters/extra",
    ];

    const responses = await Promise.all(missingUrls.map((url) => fetch(`${baseUrl}${url}`)));
    for (const response of responses) {
      expect(response.status).toBe(404);
      expect(response.headers.get("cache-control")).toContain("s-maxage=3600");
      const body = await response.json();
      expect(body.status).toBe(404);
      expect(typeof body.error).toBe("string");
      expect(typeof body.path).toBe("string");
    }
  });
});

function collectSourceFiles(dirPath) {
  const files = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSourceFiles(fullPath));
    } else if (/\.(js|jsx|mjs|cjs)$/.test(entry.name)) {
      files.push(fullPath);
    }
  }
  return files;
}

describe("independência total em runtime e fluxos integrados da aplicação", () => {
  it("não mantém nenhuma referência externa a pokeapi.co ou raw.githubusercontent.com no código de runtime", () => {
    const runtimeFiles = [
      ...collectSourceFiles(path.resolve("app")),
      ...collectSourceFiles(path.resolve("components")),
      ...collectSourceFiles(path.resolve("lib")),
      path.resolve("proxy.js"),
      path.resolve("next.config.mjs"),
    ];

    const offenders = [];
    for (const filePath of runtimeFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      if (content.includes("pokeapi.co") || content.includes("raw.githubusercontent.com")) {
        offenders.push(path.relative(process.cwd(), filePath));
      }
    }

    expect(offenders).toEqual([]);
  });

  it("atende rotas da Pokédex, detalhes, moves, abilities e Team Builder 100% via PostgreSQL", async () => {
    const [
      pokedexRes,
      detailRes,
      missingDetailRes,
      moveRes,
      missingMoveRes,
      abilityRes,
      missingAbilityRes,
      batchRes,
      candidatesRes,
    ] = await Promise.all([
      fetch(`${baseUrl}/api/pokedex?page=1&pageSize=6`),
      fetch(`${baseUrl}/api/pokemon/pikachu`),
      fetch(`${baseUrl}/api/pokemon/pokemon-inexistente-xyz`),
      fetch(`${baseUrl}/api/move/thunderbolt`),
      fetch(`${baseUrl}/api/move/move-inexistente-xyz`),
      fetch(`${baseUrl}/api/ability/static`),
      fetch(`${baseUrl}/api/ability/ability-inexistente-xyz`),
      fetch(`${baseUrl}/api/pokemon/batch?slugs=pikachu,vulpix-alola`),
      fetch(`${baseUrl}/api/team-builder/candidates?generation=1&page=1&pageSize=6`),
    ]);

    expect(pokedexRes.status).toBe(200);
    expect(detailRes.status).toBe(200);
    expect(missingDetailRes.status).toBe(404);
    expect(moveRes.status).toBe(200);
    expect(missingMoveRes.status).toBe(404);
    expect(abilityRes.status).toBe(200);
    expect(missingAbilityRes.status).toBe(404);
    expect(batchRes.status).toBe(200);
    expect(candidatesRes.status).toBe(200);

    const [pokedex, detail, move, ability, batch, candidates] = await Promise.all([
      pokedexRes.json(),
      detailRes.json(),
      moveRes.json(),
      abilityRes.json(),
      batchRes.json(),
      candidatesRes.json(),
    ]);

    expect(pokedex.total).toBe(1082);
    expect(pokedex.items).toHaveLength(6);
    expect(pokedex.items[0].spriteUrl).toBe("/sprites/official-artwork/1.webp");
    expect(pokedex.items[0].fallbackSpriteUrl).toBe("/sprites/front-default/1.webp");

    expect(detail.slug).toBe("pikachu");
    expect(detail.spriteUrl).toBe("/sprites/official-artwork/25.webp");
    expect(detail.evolutionChain.spriteUrl).toMatch(/^\/sprites\/official-artwork\/\d+\.webp$/);
    expect(JSON.stringify(detail)).not.toContain("pokeapi.co");
    expect(JSON.stringify(detail)).not.toContain("raw.githubusercontent.com");

    expect(move.slug).toBe("thunderbolt");
    expect(ability.slug).toBe("static");
    expect(batch.items["vulpix-alola"].spriteUrl).toBe("/sprites/official-artwork/10103.webp");
    expect(candidates.items.length).toBeGreaterThan(0);

    const teamRes = await fetch(`${baseUrl}/api/team-builder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        options: {
          mode: "optimized",
          generation: 1,
          onlyNewInGeneration: false,
          includeSpecial: false,
          limitOneStarter: true,
        },
        lockedSlots: [],
        variationSeed: 1,
      }),
    });
    expect(teamRes.status).toBe(200);
    const team = await teamRes.json();
    expect(team.slots).toHaveLength(6);
    expect(JSON.stringify(team)).not.toContain("raw.githubusercontent.com");
  });

  it("serve sprites WebP locais com status 200 e trata formas fora do catálogo com spriteUrl null sem quebrar", async () => {
    const [artworkRes, frontRes, nonCatalogApiRes, nonCatalogPageRes] = await Promise.all([
      fetch(`${baseUrl}/sprites/official-artwork/25.webp`),
      fetch(`${baseUrl}/sprites/front-default/25.webp`),
      fetch(`${baseUrl}/api/pokemon/pikachu-rock-star`),
      fetch(`${baseUrl}/pokemon/pikachu-rock-star`),
    ]);

    expect(artworkRes.status).toBe(200);
    expect(artworkRes.headers.get("content-type")).toContain("image/webp");
    expect(frontRes.status).toBe(200);
    expect(frontRes.headers.get("content-type")).toContain("image/webp");

    expect(nonCatalogApiRes.status).toBe(200);
    const nonCatalogDetail = await nonCatalogApiRes.json();
    expect(nonCatalogDetail.slug).toBe("pikachu-rock-star");
    expect(nonCatalogDetail.spriteUrl).toBeNull();
    expect(nonCatalogDetail.fallbackSpriteUrl).toBeNull();

    expect(nonCatalogPageRes.status).toBe(200);
    const html = await nonCatalogPageRes.text();
    expect(html).toContain("Pikachu Rock Star");
    expect(html).toContain("Sprite de Pikachu Rock Star indisponível");
  });
});
