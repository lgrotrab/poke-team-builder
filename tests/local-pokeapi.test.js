import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, inject, it } from "vitest";
import {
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
  it("expõe os metadados gravados na carga experimental", async () => {
    const metadata = await getLocalSyncMetadata();
    expect(metadata.schema_version).toBe("2");
    expect(metadata.dataset).toBe("fake-test-seed");
    expect(metadata.compression).toBe("jsonb-lz4");
    expect(metadata.language_filter).toBe("en");
    expect(Number(metadata.resource_count)).toBe(14);
    expect(Number(metadata.record_count)).toBe(55);
    expect(Number(metadata.subresource_count)).toBe(9);
  });

  it("carrega o catálogo completo sem truncamento do limite HTTP", async () => {
    const allPokemon = await getLocalAllResourceItems("pokemon");
    expect(allPokemon.count).toBe(allPokemon.results.length);
    expect(allPokemon.results).toHaveLength(9);
    expect(allPokemon.results[0]).toEqual({
      name: "sparkit",
      url: "/api/data/pokemon/1/",
    });
  });

  it("resolve endpoints relativos e URLs já reescritas diretamente no PostgreSQL", async () => {
    const [fromRelative, fromRewritten, fromSlug, encounters, fullQuery] = await Promise.all([
      resolveLocalPokeApiPath("/pokemon/1"),
      resolveLocalPokeApiPath("/api/data/pokemon/1/"),
      resolveLocalPokeApiPath("/pokemon/sparkit"),
      resolveLocalPokeApiPath("/api/data/pokemon/1/encounters"),
      resolveLocalPokeApiPath("/pokemon?limit=1500&offset=0"),
    ]);

    expect(fromRelative.id).toBe(1);
    expect(fromRelative.name).toBe("sparkit");
    expect(fromRewritten).toEqual(fromRelative);
    expect(fromSlug).toEqual(fromRelative);
    expect(Array.isArray(encounters)).toBe(true);
    expect(encounters.length).toBeGreaterThan(0);
    expect(fullQuery.results).toHaveLength(9);
  });

  it("resolve slug duplicado de item de forma determinística pelo menor ID", async () => {
    const [bySlug, byHigherId] = await Promise.all([
      resolveLocalPokeApiPath("/item/test-berry"),
      resolveLocalPokeApiPath("/item/200"),
    ]);

    expect(bySlug.id).toBe(100);
    expect(bySlug.name).toBe("test-berry");
    expect(byHigherId.id).toBe(200);
    expect(byHigherId.name).toBe("test-berry");
  });
});

describe("API espelho local /api/data no PostgreSQL (sem mocks)", () => {
  it("retorna o diretório raiz com os 14 recursos experimentais e Cache-Control adequado", async () => {
    const response = await fetch(`${baseUrl}/api/data`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");

    const data = await response.json();
    expect(Object.keys(data)).toHaveLength(14);
    expect(data.pokemon).toBe("/api/data/pokemon/");
    expect(data["evolution-chain"]).toBe("/api/data/evolution-chain/");
    expect(data.meta).toBe("/api/data/meta/");
  });

  it("pagina listagens ordenadas por ID com count, next e previous coerentes", async () => {
    const firstPageResponse = await fetch(`${baseUrl}/api/data/pokemon?limit=3&offset=0`);
    expect(firstPageResponse.status).toBe(200);
    const firstPage = await firstPageResponse.json();

    expect(firstPage.count).toBe(9);
    expect(firstPage.results).toHaveLength(3);
    expect(firstPage.previous).toBeNull();
    expect(firstPage.next).toBe("/api/data/pokemon?offset=3&limit=3");
    expect(firstPage.results[0]).toEqual({ name: "sparkit", url: "/api/data/pokemon/1/" });

    const middleResponse = await fetch(`${baseUrl}/api/data/pokemon?limit=3&offset=3`);
    expect(middleResponse.status).toBe(200);
    const middlePage = await middleResponse.json();
    expect(middlePage.results).toHaveLength(3);
    expect(middlePage.previous).toBe("/api/data/pokemon?offset=0&limit=3");
    expect(middlePage.next).toBe("/api/data/pokemon?offset=6&limit=3");

    const partialPrevResponse = await fetch(`${baseUrl}/api/data/pokemon?limit=4&offset=2`);
    expect(partialPrevResponse.status).toBe(200);
    const partialPrev = await partialPrevResponse.json();
    expect(partialPrev.previous).toBe("/api/data/pokemon?offset=0&limit=2");
  });

  it("atende consultas por ID, por slug e sub-recursos sem URLs externas", async () => {
    const [byIdRes, bySlugRes, encByIdRes, encBySlugRes] = await Promise.all([
      fetch(`${baseUrl}/api/data/pokemon/1`),
      fetch(`${baseUrl}/api/data/pokemon/sparkit`),
      fetch(`${baseUrl}/api/data/pokemon/1/encounters`),
      fetch(`${baseUrl}/api/data/pokemon/sparkit/encounters`),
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
    expect(byId.species.url).toBe("/api/data/pokemon-species/1/");
    expect(byId.location_area_encounters).toBe("/api/data/pokemon/1/encounters");
    expect(byId.sprites.other["official-artwork"].front_default).toBe(
      "/sprites/official-artwork/25.webp",
    );
    expect(byId.sprites.front_default).toBe("/sprites/front-default/25.webp");
    expect(JSON.stringify(byId)).not.toContain("pokeapi.co");
    expect(JSON.stringify(byId)).not.toContain("raw.githubusercontent.com");

    expect(encById).toEqual(encBySlug);
    expect(Array.isArray(encById)).toBe(true);
    expect(encById.length).toBeGreaterThan(0);
    expect(encById[0].location_area.url).toMatch(/^\/api\/data\/location-area\/\d+\/$/);
  });

  it("atende recursos sem campo name/slug, IDs negativos e recurso singleton meta", async () => {
    const [chainListRes, chainRes, negativeAilmentRes, metaRes] = await Promise.all([
      fetch(`${baseUrl}/api/data/evolution-chain?limit=3&offset=0`),
      fetch(`${baseUrl}/api/data/evolution-chain/1`),
      fetch(`${baseUrl}/api/data/move-ailment/-1`),
      fetch(`${baseUrl}/api/data/meta`),
    ]);

    expect(chainListRes.status).toBe(200);
    expect(chainRes.status).toBe(200);
    expect(negativeAilmentRes.status).toBe(200);
    expect(metaRes.status).toBe(200);

    const [chainList, chain, negativeAilment, meta] = await Promise.all([
      chainListRes.json(),
      chainRes.json(),
      negativeAilmentRes.json(),
      metaRes.json(),
    ]);

    expect(chainList.results[0]).toEqual({ url: "/api/data/evolution-chain/1/" });
    expect("name" in chainList.results[0]).toBe(false);
    expect(chain.id).toBe(1);
    expect(chain.chain.species.url).toMatch(/^\/api\/data\/pokemon-species\/\d+\/$/);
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
      "/api/data/pokemon/1/subrecurso-inexistente",
      "/api/data/pokemon/pokemon-inexistente-xyz/encounters",
      "/api/data/pokemon/1/encounters/extra",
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

  it("atende rotas da Pokédex, detalhes, moves, abilities e Team Builder via PostgreSQL", async () => {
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
      fetch(`${baseUrl}/api/pokemon/sparkit`),
      fetch(`${baseUrl}/api/pokemon/pokemon-inexistente-xyz`),
      fetch(`${baseUrl}/api/move/spark-jolt`),
      fetch(`${baseUrl}/api/move/move-inexistente-xyz`),
      fetch(`${baseUrl}/api/ability/static-coat`),
      fetch(`${baseUrl}/api/ability/ability-inexistente-xyz`),
      fetch(`${baseUrl}/api/pokemon/batch?slugs=sparkit,sparkit-alola`),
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

    expect(pokedex.total).toBe(9);
    expect(pokedex.items).toHaveLength(6);
    expect(pokedex.items[0].slug).toBe("sparkit");
    expect(pokedex.items[0].spriteUrl).toBe("/sprites/official-artwork/25.webp");
    expect(pokedex.items[0].fallbackSpriteUrl).toBe("/sprites/front-default/25.webp");

    expect(detail.slug).toBe("sparkit");
    expect(detail.spriteUrl).toBe("/sprites/official-artwork/25.webp");
    expect(detail.evolutionChain.spriteUrl).toMatch(/^\/sprites\/official-artwork\/\d+\.webp$/);
    expect(JSON.stringify(detail)).not.toContain("pokeapi.co");
    expect(JSON.stringify(detail)).not.toContain("raw.githubusercontent.com");

    expect(move.slug).toBe("spark-jolt");
    expect(ability.slug).toBe("static-coat");
    expect(batch.items["sparkit-alola"].regionalForm).toBe("alola");
    expect(candidates.items).toHaveLength(6);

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

  it("serve sprites WebP locais com status 200 e trata forma experimental sem sprite sem quebrar", async () => {
    const [artworkRes, frontRes, noSpriteApiRes, noSpritePageRes] = await Promise.all([
      fetch(`${baseUrl}/sprites/official-artwork/25.webp`),
      fetch(`${baseUrl}/sprites/front-default/25.webp`),
      fetch(`${baseUrl}/api/pokemon/sparkit-alola`),
      fetch(`${baseUrl}/pokemon/sparkit-alola`),
    ]);

    expect(artworkRes.status).toBe(200);
    expect(artworkRes.headers.get("content-type")).toContain("image/webp");
    expect(frontRes.status).toBe(200);
    expect(frontRes.headers.get("content-type")).toContain("image/webp");

    expect(noSpriteApiRes.status).toBe(200);
    const noSpriteDetail = await noSpriteApiRes.json();
    expect(noSpriteDetail.slug).toBe("sparkit-alola");
    expect(noSpriteDetail.spriteUrl).toBeNull();
    expect(noSpriteDetail.fallbackSpriteUrl).toBeNull();

    expect(noSpritePageRes.status).toBe(200);
    const html = await noSpritePageRes.text();
    expect(html).toContain("Sparkit (Alola)");
    expect(html).toContain("Sprite de Sparkit (Alola) indisponível");
  });
});
