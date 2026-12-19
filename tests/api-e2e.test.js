import fs from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, inject, it } from "vitest";
import { MAX_HTTP_PAGE_LIMIT, closeLocalPokeApiDb, getLocalDatabaseInfo } from "@/lib/pokeapi-db";

const baseUrl = inject("baseUrl");

afterAll(async () => {
  await closeLocalPokeApiDb();
});

// Lista oficial de rotas de API cobertas por esta suíte E2E (usada para detectar novos endpoints sem teste)
const COVERED_API_ENDPOINTS = [
  "app/api/ability/[slug]/route.js",
  "app/api/data/[...segments]/route.js",
  "app/api/data/route.js",
  "app/api/move/[slug]/route.js",
  "app/api/pokedex/route.js",
  "app/api/pokemon/[slug]/route.js",
  "app/api/pokemon/batch/route.js",
  "app/api/status/route.js",
  "app/api/team-builder/candidates/route.js",
  "app/api/team-builder/route.js",
];

// Percorre app/api recursivamente para listar todos os arquivos route.js registrados na aplicação
function collectApiRouteFiles(dirPath) {
  const routes = [];
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      routes.push(...collectApiRouteFiles(fullPath));
    } else if (entry.name === "route.js") {
      routes.push(path.relative(process.cwd(), fullPath).split(path.sep).join("/"));
    }
  }
  return routes.sort();
}

describe("cobertura obrigatória de testes E2E dos endpoints da API", () => {
  it("possui teste E2E registrado para todos os endpoints em app/api/**/route.js", () => {
    const discoveredRoutes = collectApiRouteFiles(path.resolve("app/api"));
    expect(discoveredRoutes).toEqual([...COVERED_API_ENDPOINTS].sort());
  });
});

describe("E2E GET /api/status", () => {
  it("retorna status ok, data/hora atuais em UTC e modelo/versão reais do PostgreSQL", async () => {
    const expectedDb = await getLocalDatabaseInfo();
    const before = Date.now();
    const response = await fetch(`${baseUrl}/api/status`);
    const after = Date.now();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const data = await response.json();
    expect(data.status).toBe("ok");
    expect(data.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(data.time).toMatch(/^\d{2}:\d{2}:\d{2}$/);
    expect(data.timezone).toBe("UTC");
    expect(data.database).toEqual(expectedDb);
    expect(data.database.model).toBe("PostgreSQL");
    expect(data.database.version).toMatch(/^19\.\d+/);

    const parsedTimestamp = Date.parse(data.timestamp);
    expect(Number.isNaN(parsedTimestamp)).toBe(false);
    expect(parsedTimestamp).toBeGreaterThanOrEqual(before - 1_000);
    expect(parsedTimestamp).toBeLessThanOrEqual(after + 1_000);
    expect(data.timestamp.startsWith(`${data.date}T${data.time}`)).toBe(true);
  });

  it("gera timestamps dinâmicos em chamadas consecutivas sem reaproveitar resposta estática", async () => {
    const first = await fetch(`${baseUrl}/api/status`).then((res) => res.json());
    await new Promise((resolve) => setTimeout(resolve, 15));
    const second = await fetch(`${baseUrl}/api/status`).then((res) => res.json());

    expect(Date.parse(second.timestamp)).toBeGreaterThan(Date.parse(first.timestamp));
  });
});

describe("E2E GET /api/data", () => {
  it("retorna o diretório raiz dos recursos do PostgreSQL com Cache-Control público", async () => {
    const response = await fetch(`${baseUrl}/api/data`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");

    const data = await response.json();
    expect(Object.keys(data)).toHaveLength(51);
    expect(data.pokemon).toBe("/api/data/pokemon/");
    expect(data.move).toBe("/api/data/move/");
    expect(data.ability).toBe("/api/data/ability/");
    expect(data.meta).toBe("/api/data/meta/");
  });
});

describe("E2E GET /api/data/[...segments]", () => {
  it("consulta listagem paginada, registro por ID/slug e sub-recurso diretamente do PostgreSQL", async () => {
    const [listRes, byIdRes, bySlugRes, encountersRes] = await Promise.all([
      fetch(`${baseUrl}/api/data/pokemon?limit=5&offset=10`),
      fetch(`${baseUrl}/api/data/pokemon/25`),
      fetch(`${baseUrl}/api/data/pokemon/pikachu`),
      fetch(`${baseUrl}/api/data/pokemon/25/encounters`),
    ]);

    expect(listRes.status).toBe(200);
    expect(byIdRes.status).toBe(200);
    expect(bySlugRes.status).toBe(200);
    expect(encountersRes.status).toBe(200);

    const [list, byId, bySlug, encounters] = await Promise.all([
      listRes.json(),
      byIdRes.json(),
      bySlugRes.json(),
      encountersRes.json(),
    ]);

    expect(list.results).toHaveLength(5);
    expect(list.count).toBeGreaterThan(1_300);
    expect(list.previous).toBe("/api/data/pokemon?offset=5&limit=5");
    expect(list.next).toBe("/api/data/pokemon?offset=15&limit=5");
    expect(byId).toEqual(bySlug);
    expect(byId.id).toBe(25);
    expect(Array.isArray(encounters)).toBe(true);
    expect(encounters.length).toBeGreaterThan(0);
  });

  it("aplica teto máximo de paginação e responde 400/404 para requisições inválidas ou ausentes", async () => {
    const [cappedRes, badParamRes, missingRes] = await Promise.all([
      fetch(`${baseUrl}/api/data/pokemon?limit=9999&offset=0`),
      fetch(`${baseUrl}/api/data/pokemon?limit=invalido`),
      fetch(`${baseUrl}/api/data/pokemon/nao-existe-e2e`),
    ]);

    expect(cappedRes.status).toBe(200);
    const capped = await cappedRes.json();
    expect(capped.results).toHaveLength(MAX_HTTP_PAGE_LIMIT);

    expect(badParamRes.status).toBe(400);
    expect(badParamRes.headers.get("cache-control")).toBe("no-store");

    expect(missingRes.status).toBe(404);
    expect(missingRes.headers.get("cache-control")).toContain("s-maxage=3600");
  });
});

describe("E2E GET /api/pokedex", () => {
  it("retorna página paginada da Pokédex com dados reais e aplica teto máximo de pageSize", async () => {
    const [pageRes, cappedRes] = await Promise.all([
      fetch(`${baseUrl}/api/pokedex?page=1&pageSize=12`),
      fetch(`${baseUrl}/api/pokedex?page=1&pageSize=200`),
    ]);

    expect(pageRes.status).toBe(200);
    expect(pageRes.headers.get("cache-control")).toContain("s-maxage=3600");
    expect(cappedRes.status).toBe(200);

    const [pageData, cappedData] = await Promise.all([pageRes.json(), cappedRes.json()]);
    expect(pageData.total).toBeGreaterThan(1_000);
    expect(pageData.page).toBe(1);
    expect(pageData.pageSize).toBe(12);
    expect(pageData.items).toHaveLength(12);
    expect(pageData.items[0].slug).toBe("bulbasaur");
    expect(pageData.items[0].types).toEqual(["grass", "poison"]);

    expect(cappedData.pageSize).toBe(48);
    expect(cappedData.items).toHaveLength(48);
  });

  it("filtra corretamente por busca textual, tipo e estreantes de uma geração", async () => {
    const [searchRes, typeGenRes] = await Promise.all([
      fetch(`${baseUrl}/api/pokedex?search=pikachu`),
      fetch(`${baseUrl}/api/pokedex?generation=2&onlyNew=1&type=electric&pageSize=24`),
    ]);

    expect(searchRes.status).toBe(200);
    expect(typeGenRes.status).toBe(200);

    const [searchData, typeGenData] = await Promise.all([searchRes.json(), typeGenRes.json()]);
    expect(searchData.items.some((item) => item.slug === "pikachu")).toBe(true);

    expect(typeGenData.items.length).toBeGreaterThan(0);
    expect(typeGenData.items.every((item) => item.types.includes("electric"))).toBe(true);
    expect(typeGenData.items.every((item) => item.introducedGeneration === 2)).toBe(true);
  });
});

describe("E2E GET /api/pokemon/[slug]", () => {
  it("retorna detalhes completos de um Pokémon padrão e de uma forma regional", async () => {
    const [pikachuRes, vulpixAlolaRes] = await Promise.all([
      fetch(`${baseUrl}/api/pokemon/pikachu`),
      fetch(`${baseUrl}/api/pokemon/vulpix-alola`),
    ]);

    expect(pikachuRes.status).toBe(200);
    expect(pikachuRes.headers.get("cache-control")).toContain("s-maxage=3600");
    expect(vulpixAlolaRes.status).toBe(200);

    const [pikachu, vulpixAlola] = await Promise.all([pikachuRes.json(), vulpixAlolaRes.json()]);

    expect(pikachu.id).toBe(25);
    expect(pikachu.slug).toBe("pikachu");
    expect(pikachu.types).toEqual(["electric"]);
    expect(pikachu.abilities.length).toBeGreaterThan(0);
    expect(pikachu.moves.length).toBeGreaterThan(0);
    expect(pikachu.evolutionChain).toBeTruthy();
    expect(pikachu.spriteUrl).toBe("/sprites/official-artwork/25.webp");

    expect(vulpixAlola.slug).toBe("vulpix-alola");
    expect(vulpixAlola.regionalForm).toBe("alola");
    expect(vulpixAlola.types).toEqual(["ice"]);
  });

  it("retorna 400 para slug inválido e 404 para Pokémon inexistente", async () => {
    const [invalidRes, missingRes] = await Promise.all([
      fetch(`${baseUrl}/api/pokemon/SLUG_INVALIDO!`),
      fetch(`${baseUrl}/api/pokemon/pokemon-inexistente-e2e`),
    ]);

    expect(invalidRes.status).toBe(400);
    expect(missingRes.status).toBe(404);
  });
});

describe("E2E GET /api/pokemon/batch", () => {
  it("retorna objeto vazio quando nenhum slug válido é enviado", async () => {
    const response = await fetch(`${baseUrl}/api/pokemon/batch`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: {} });
  });

  it("carrega múltiplos Pokémon válidos em lote ignorando duplicados, inválidos e ausentes", async () => {
    const response = await fetch(
      `${baseUrl}/api/pokemon/batch?slugs=pikachu,charizard,pikachu,nao-existe-e2e,INVALIDO!`,
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=3600");

    const data = await response.json();
    expect(Object.keys(data.items).sort()).toEqual(["charizard", "pikachu"]);
    expect(data.items.pikachu.id).toBe(25);
    expect(data.items.charizard.id).toBe(6);
  });
});

describe("E2E GET /api/move/[slug]", () => {
  it("retorna detalhes reais de um golpe existente no PostgreSQL", async () => {
    const response = await fetch(`${baseUrl}/api/move/thunderbolt`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");

    const move = await response.json();
    expect(move.slug).toBe("thunderbolt");
    expect(move.name).toBe("Thunderbolt");
    expect(move.type).toBe("electric");
    expect(move.damageClass).toBe("special");
    expect(move.power).toBe(90);
    expect(move.accuracy).toBe(100);
    expect(move.pp).toBe(15);
  });

  it("retorna 400 para slug inválido e 404 para golpe inexistente", async () => {
    const [invalidRes, missingRes] = await Promise.all([
      fetch(`${baseUrl}/api/move/GOLPE_INVALIDO!`),
      fetch(`${baseUrl}/api/move/golpe-inexistente-e2e`),
    ]);

    expect(invalidRes.status).toBe(400);
    expect(missingRes.status).toBe(404);
  });
});

describe("E2E GET /api/ability/[slug]", () => {
  it("retorna detalhes reais de uma habilidade existente no PostgreSQL", async () => {
    const response = await fetch(`${baseUrl}/api/ability/static`);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("s-maxage=86400");

    const ability = await response.json();
    expect(ability.slug).toBe("static");
    expect(ability.name).toBe("Static");
    expect(ability.introducedGeneration).toBe(3);
    expect(ability.pokemonCount).toBeGreaterThan(0);
    expect(typeof ability.shortEffect).toBe("string");
  });

  it("retorna 400 para slug inválido e 404 para habilidade inexistente", async () => {
    const [invalidRes, missingRes] = await Promise.all([
      fetch(`${baseUrl}/api/ability/HABILIDADE_INVALIDA!`),
      fetch(`${baseUrl}/api/ability/habilidade-inexistente-e2e`),
    ]);

    expect(invalidRes.status).toBe(400);
    expect(missingRes.status).toBe(404);
  });
});

describe("E2E GET /api/team-builder/candidates", () => {
  it("retorna formas finais elegíveis filtradas por geração, tipo e busca respeitando teto de página", async () => {
    const [filteredRes, cappedRes] = await Promise.all([
      fetch(
        `${baseUrl}/api/team-builder/candidates?generation=1&type=fire&search=charizard&page=1&pageSize=10`,
      ),
      fetch(`${baseUrl}/api/team-builder/candidates?generation=1&page=1&pageSize=100`),
    ]);

    expect(filteredRes.status).toBe(200);
    expect(filteredRes.headers.get("cache-control")).toContain("s-maxage=3600");
    expect(cappedRes.status).toBe(200);

    const [filtered, capped] = await Promise.all([filteredRes.json(), cappedRes.json()]);
    expect(filtered.total).toBeGreaterThanOrEqual(1);
    expect(filtered.items.some((item) => item.slug === "charizard")).toBe(true);
    expect(filtered.items.every((item) => item.types.includes("fire"))).toBe(true);

    expect(capped.pageSize).toBe(36);
    expect(capped.items).toHaveLength(36);
  });
});

describe("E2E POST /api/team-builder", () => {
  it("gera um time otimizado de 6 Pokémon com análise estratégica a partir do PostgreSQL", async () => {
    const response = await fetch(`${baseUrl}/api/team-builder`, {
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

    expect(response.status).toBe(200);
    const result = await response.json();

    expect(result.slots).toHaveLength(6);
    expect(result.eligiblePoolCount).toBeGreaterThan(50);
    expect(result.analysis).toBeTruthy();

    const activeSlugs = result.slots.map((slot) => slot.recommendations[slot.selectedIndex]?.slug);
    expect(new Set(activeSlugs).size).toBe(6);
  });

  it("respeita slots travados e modo aleatório", async () => {
    const response = await fetch(`${baseUrl}/api/team-builder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        options: {
          mode: "random",
          generation: 1,
          includeSpecial: false,
        },
        lockedSlots: [
          {
            slotIndex: 0,
            slug: "charizard",
            isManual: true,
          },
        ],
        variationSeed: 42,
      }),
    });

    expect(response.status).toBe(200);
    const result = await response.json();

    expect(result.slots).toHaveLength(6);
    expect(result.slots[0].locked).toBe(true);
    expect(result.slots[0].recommendations[result.slots[0].selectedIndex].slug).toBe("charizard");
  });

  it("retorna 400 quando o corpo JSON da requisição é inválido", async () => {
    const response = await fetch(`${baseUrl}/api/team-builder`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{json-invalido",
    });

    expect(response.status).toBe(400);
    const data = await response.json();
    expect(typeof data.error).toBe("string");
  });
});
