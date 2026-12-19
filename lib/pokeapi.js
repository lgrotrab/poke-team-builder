import { cache } from "react";
import { cacheLife } from "next/cache";
import { isParadoxSpecies } from "@/lib/generations";
import { AsyncCache } from "@/lib/lru-cache";
import {
  LOCAL_API_BASE_PATH,
  LocalPokeApiError,
  getLocalAllResourceItems,
  resolveLocalPokeApiPath,
} from "@/lib/pokeapi-db";
import {
  buildCatalogEntries,
  buildGenerationGameplayDiffs,
  detectSpecialFormFlags,
  extractIdFromUrl,
  extractRegionalFormOptions,
  mapRawAbilities,
  mapRawAbilityDetail,
  mapRawEncounters,
  mapRawEvolutionChain,
  mapRawMoveDetail,
  mapRawMoves,
  mapRawPokemonToSummary,
} from "@/lib/pokemon-mappers";
import { POKEMON_TYPES } from "@/lib/type-chart";

export const POKEAPI_BASE_URL = LOCAL_API_BASE_PATH;

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 horas
const LONG_TTL_MS = 1000 * 60 * 60 * 24; // 24 horas
const DETAIL_TTL_MS = 1000 * 60 * 60 * 6; // 6 horas
const BATCH_CONCURRENCY = 12;

const MOVE_DAMAGE_CLASSES = ["physical", "special", "status"];

// Versão do formato de detalhes; mudar este valor invalida automaticamente caches antigos
const DETAIL_CACHE_VERSION = "v4";

const rawResponseCache = new AsyncCache({ maxEntries: 2500, defaultTtlMs: DEFAULT_CACHE_TTL_MS });
const catalogCache = new AsyncCache({ maxEntries: 2, defaultTtlMs: LONG_TTL_MS });
const summaryCache = new AsyncCache({ maxEntries: 1400, defaultTtlMs: LONG_TTL_MS });
const detailCache = new AsyncCache({ maxEntries: 400, defaultTtlMs: DETAIL_TTL_MS });
const typeSlugsCache = new AsyncCache({ maxEntries: 24, defaultTtlMs: LONG_TTL_MS });
const playableGenerationSlugsCache = new AsyncCache({ maxEntries: 12, defaultTtlMs: LONG_TTL_MS });
const moveMetadataCache = new AsyncCache({ maxEntries: 2, defaultTtlMs: LONG_TTL_MS });
const moveDetailCache = new AsyncCache({ maxEntries: 500, defaultTtlMs: LONG_TTL_MS });
const abilityDetailCache = new AsyncCache({ maxEntries: 350, defaultTtlMs: LONG_TTL_MS });

// Erro personalizado para identificar rapidamente falhas ao consultar a PokéAPI
export class PokeApiError extends Error {
  constructor(message, status, url) {
    super(message);
    this.name = "PokeApiError";
    this.status = status;
    this.url = url;
  }
}

function normalizeLocalEndpoint(endpointOrUrl) {
  const trimmed = String(endpointOrUrl ?? "").trim();
  if (trimmed === LOCAL_API_BASE_PATH || trimmed.startsWith(`${LOCAL_API_BASE_PATH}/`)) {
    return trimmed;
  }
  const normalizedPath = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${LOCAL_API_BASE_PATH}${normalizedPath}`;
}

// Lê os dados diretamente do banco PostgreSQL, preservando o contrato de PokeApiError
async function readLocalResource(endpointOrUrl) {
  const normalizedUrl = normalizeLocalEndpoint(endpointOrUrl);
  try {
    return await resolveLocalPokeApiPath(normalizedUrl, { enforceMaxLimit: false });
  } catch (error) {
    if (error instanceof LocalPokeApiError) {
      throw new PokeApiError(error.message, error.status, error.path ?? normalizedUrl);
    }

    throw new PokeApiError(
      `Erro ao consultar o banco PostgreSQL da PokéAPI: ${error instanceof Error ? error.message : String(error)}`,
      500,
      normalizedUrl,
    );
  }
}

// Busca dados na cópia local da PokéAPI reaproveitando o cache em memória
export async function fetchPokeApi(endpointOrUrl, options) {
  const normalizedUrl = normalizeLocalEndpoint(endpointOrUrl);
  return rawResponseCache.getOrLoad(
    normalizedUrl,
    () => readLocalResource(normalizedUrl),
    options?.ttlMs,
  );
}

// Processa vários itens ao mesmo tempo, mas limita quantas chamadas rodam juntas
// para manter o carregamento rápido sem sobrecarregar a PokéAPI
export async function mapWithConcurrency(items, concurrency, mapper) {
  if (items.length === 0) {
    return [];
  }

  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

export function clearPokeApiCache() {
  rawResponseCache.clear();
}

// Monta um índice único com o tipo e a categoria (físico, especial ou status) de todos os golpes
// buscando os 18 tipos e as 3 categorias com limite de chamadas simultâneas para não falhar na PokéAPI
export async function getMoveMetadataIndex() {
  return moveMetadataCache.getOrLoad("all-moves-meta:v2", async () => {
    const tasks = [
      ...POKEMON_TYPES.map((type) => ({ kind: "type", key: type, endpoint: `/type/${type}` })),
      ...MOVE_DAMAGE_CLASSES.map((damageClass) => ({
        kind: "damageClass",
        key: damageClass,
        endpoint: `/move-damage-class/${damageClass}`,
      })),
    ];

    const responses = await mapWithConcurrency(tasks, 6, async (task) => {
      try {
        const data = await fetchPokeApi(task.endpoint, { ttlMs: LONG_TTL_MS });
        return { ...task, data };
      } catch {
        return null;
      }
    });

    const index = new Map();

    for (const item of responses) {
      if (!item?.data?.moves) {
        continue;
      }

      for (const move of item.data.moves) {
        const entry = index.get(move.name) ?? { type: null, damageClass: null };
        if (item.kind === "type") {
          entry.type = item.key;
        } else {
          entry.damageClass = item.key;
        }
        index.set(move.name, entry);
      }
    }

    // Se todas as chamadas falharem, lança erro para não guardar um índice vazio no cache
    if (index.size === 0) {
      throw new Error("Não foi possível carregar os tipos e categorias dos golpes.");
    }

    return index;
  });
}

// Busca uma única vez a lista completa de Pokémon (Gen 1 a 9 + formas regionais) já ordenada,
// lendo direto do banco PostgreSQL sem truncamento de paginação HTTP
export async function getPokemonCatalog() {
  return catalogCache.getOrLoad("national-catalog", async () => {
    const list = await getLocalAllResourceItems("pokemon");
    return buildCatalogEntries(list.results);
  });
}

// Cria um mapa rápido para encontrar qualquer Pokémon do catálogo pelo nome curto
export async function getPokemonCatalogIndex() {
  const catalog = await getPokemonCatalog();
  return new Map(catalog.map((entry) => [entry.slug, entry]));
}

// Retorna o conjunto de Pokémon que possuem um determinado tipo (ex.: "fire")
export async function getSlugsForType(type) {
  return typeSlugsCache.getOrLoad(type, async () => {
    const data = await fetchPokeApi(`/type/${type}`, { ttlMs: LONG_TTL_MS });
    return new Set(data.pokemon.map((entry) => entry.pokemon.name));
  });
}

// Descobre todos os Pokémon jogáveis em uma geração:
// - Nas Gerações 1 a 7, todos os Pokémon lançados até aquela geração podiam ser usados.
// - Nas Gerações 8 e 9, consulta as Pokédex dos jogos daquela geração para saber quem está disponível.
export async function getPlayableSlugsForGeneration(generation) {
  return playableGenerationSlugsCache.getOrLoad(`gen-${generation}`, async () => {
    const catalog = await getPokemonCatalog();

    if (generation <= 7) {
      const slugs = new Set();
      for (const entry of catalog) {
        if (entry.introducedGeneration <= generation) {
          slugs.add(entry.slug);
        }
      }
      return slugs;
    }

    const genData = await fetchPokeApi(`/generation/${generation}`, { ttlMs: LONG_TTL_MS });

    // Busca todos os grupos de jogos da geração ao mesmo tempo
    const versionGroups = await Promise.all(
      genData.version_groups.map((vg) => fetchPokeApi(vg.url, { ttlMs: LONG_TTL_MS })),
    );

    const pokedexUrls = new Set();
    for (const vg of versionGroups) {
      for (const pokedex of vg.pokedexes) {
        pokedexUrls.add(pokedex.url);
      }
    }

    // Busca todas as Pokédex regionais da geração ao mesmo tempo
    const pokedexes = await Promise.all(
      Array.from(pokedexUrls).map((url) => fetchPokeApi(url, { ttlMs: LONG_TTL_MS })),
    );

    const playableSpeciesIds = new Set();
    for (const species of genData.pokemon_species) {
      playableSpeciesIds.add(extractIdFromUrl(species.url));
    }
    for (const pokedex of pokedexes) {
      for (const entry of pokedex.pokemon_entries) {
        playableSpeciesIds.add(extractIdFromUrl(entry.pokemon_species.url));
      }
    }

    const slugs = new Set();
    for (const entry of catalog) {
      if (
        entry.introducedGeneration <= generation &&
        playableSpeciesIds.has(entry.nationalDexNumber)
      ) {
        slugs.add(entry.slug);
      }
    }

    return slugs;
  });
}

// Busca e guarda na memória o resumo de um Pokémon (imagem, tipos e barras de status)
export async function getPokemonSummary(idOrSlug, catalogEntry) {
  const key = String(idOrSlug).toLowerCase();
  return summaryCache.getOrLoad(key, async () => {
    const raw = await fetchPokeApi(`/pokemon/${key}`, { ttlMs: LONG_TTL_MS });
    const summary = mapRawPokemonToSummary(raw, catalogEntry);
    summaryCache.set(String(summary.id), summary);
    summaryCache.set(summary.slug, summary);
    return summary;
  });
}

// Carrega o resumo de vários Pokémon em paralelo respeitando o limite de chamadas simultâneas
export async function getPokemonSummariesBatch(entries) {
  return mapWithConcurrency(entries, BATCH_CONCURRENCY, (entry) =>
    getPokemonSummary(entry.slug, entry),
  );
}

// Aplica busca por nome/número, filtro de tipagem, filtro de geração (jogáveis ou só novos)
// e carrega os detalhes apenas da página que o usuário está vendo
export async function queryPokedex(params) {
  const safePageSize = Math.max(1, Math.min(params.pageSize, 60));
  const normalizedSearch = params.search?.trim().toLowerCase() ?? "";
  const numericSearch = normalizedSearch.replace(/^#/, "");
  const filterOnlyNew = Boolean(params.generation && params.onlyNewInGeneration);

  const [catalog, typeSlugs, generationSlugs] = await Promise.all([
    getPokemonCatalog(),
    params.type ? getSlugsForType(params.type) : Promise.resolve(null),
    params.generation && !filterOnlyNew
      ? getPlayableSlugsForGeneration(params.generation)
      : Promise.resolve(null),
  ]);

  const filtered = [];
  for (const entry of catalog) {
    if (typeSlugs && !typeSlugs.has(entry.slug)) {
      continue;
    }
    if (filterOnlyNew && entry.introducedGeneration !== params.generation) {
      continue;
    }
    if (generationSlugs && !generationSlugs.has(entry.slug)) {
      continue;
    }
    if (normalizedSearch) {
      const matchesName =
        entry.displayName.toLowerCase().includes(normalizedSearch) ||
        entry.slug.includes(normalizedSearch);
      const matchesNumber =
        numericSearch.length > 0 &&
        /^\d+$/.test(numericSearch) &&
        String(entry.nationalDexNumber).includes(numericSearch);

      if (!matchesName && !matchesNumber) {
        continue;
      }
    }
    filtered.push(entry);
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.max(1, Math.min(params.page, totalPages));
  const startIndex = (safePage - 1) * safePageSize;
  const pageSlice = filtered.slice(startIndex, startIndex + safePageSize);

  const items = await getPokemonSummariesBatch(pageSlice);

  return {
    items,
    total,
    page: safePage,
    pageSize: safePageSize,
    totalPages,
  };
}

export async function getEvolutionChainByUrl(url) {
  return fetchPokeApi(url, { ttlMs: LONG_TTL_MS });
}

// Reúne todas as informações do modal de detalhes buscando dados independentes ao mesmo tempo
export async function getPokemonDetail(idOrSlug) {
  const key = String(idOrSlug).toLowerCase();
  const cacheKey = `${DETAIL_CACHE_VERSION}:${key}`;

  const detail = await detailCache.getOrLoad(cacheKey, async () => {
    const [rawPokemon, catalogIndex, moveMetadataIndex] = await Promise.all([
      fetchPokeApi(`/pokemon/${key}`, { ttlMs: DETAIL_TTL_MS }),
      getPokemonCatalogIndex(),
      getMoveMetadataIndex().catch(() => new Map()),
    ]);

    const catalogEntry = catalogIndex.get(rawPokemon.name);
    const summary = mapRawPokemonToSummary(rawPokemon, catalogEntry);

    // Busca dados da espécie e locais de captura ao mesmo tempo
    const [species, rawEncounters] = await Promise.all([
      fetchPokeApi(rawPokemon.species.url, { ttlMs: LONG_TTL_MS }),
      fetchPokeApi(`/pokemon/${rawPokemon.id}/encounters`, { ttlMs: DETAIL_TTL_MS }).catch(
        () => [],
      ),
    ]);

    const rawEvolutionChain = species.evolution_chain?.url
      ? await getEvolutionChainByUrl(species.evolution_chain.url).catch(() => null)
      : null;

    const moves = mapRawMoves(rawPokemon, moveMetadataIndex);
    const abilities = mapRawAbilities(rawPokemon);
    const { hasMegaEvolution, hasGigantamax } = detectSpecialFormFlags(species);

    const builtDetail = {
      ...summary,
      heightDecimeters: rawPokemon.height,
      weightHectograms: rawPokemon.weight,
      isLegendary: species.is_legendary,
      isMythical: species.is_mythical,
      isParadox: isParadoxSpecies(summary.nationalDexNumber),
      abilities,
      moves,
      evolutionChain: rawEvolutionChain ? mapRawEvolutionChain(rawEvolutionChain.chain) : null,
      encounters: mapRawEncounters(rawEncounters),
      regionalForms: extractRegionalFormOptions(species),
      generationDifferences: buildGenerationGameplayDiffs(
        rawPokemon,
        summary.introducedGeneration,
        moves,
      ),
      hasMegaEvolution,
      hasGigantamax,
    };

    if (moveMetadataIndex.size > 0) {
      detailCache.set(`${DETAIL_CACHE_VERSION}:${builtDetail.id}`, builtDetail);
      detailCache.set(`${DETAIL_CACHE_VERSION}:${builtDetail.slug}`, builtDetail);
    }

    return builtDetail;
  });

  // Se algum golpe veio sem tipo/categoria por falha temporária, evita fixar o resultado no cache
  if (detail.moves.length > 0 && !detail.moves.some((m) => m.type && m.damageClass)) {
    detailCache.delete(cacheKey);
  }

  return detail;
}

// Busca e guarda em cache os detalhes completos de um golpe (poder, precisão, PP e efeitos)
export async function getMoveDetail(slug) {
  const key = String(slug).trim().toLowerCase();
  return moveDetailCache.getOrLoad(key, async () => {
    const raw = await fetchPokeApi(`/move/${key}`, { ttlMs: LONG_TTL_MS });
    return mapRawMoveDetail(raw);
  });
}

// Busca e guarda em cache os detalhes completos de uma habilidade (efeito em batalha e histórico)
export async function getAbilityDetail(slug) {
  const key = String(slug).trim().toLowerCase();
  return abilityDetailCache.getOrLoad(key, async () => {
    const raw = await fetchPokeApi(`/ability/${key}`, { ttlMs: LONG_TTL_MS });
    return mapRawAbilityDetail(raw);
  });
}

// Em produção, erros lançados de dentro de "use cache" são serializados pelo React Flight e
// perdem a classe PokeApiError; encapsulamos o 404 em um valor serializável e relançamos fora do cache.
function wrapNotFoundForCache(error) {
  if (error instanceof PokeApiError && error.status === 404) {
    return {
      __pokeApiNotFound: true,
      message: error.message,
      url: error.url,
    };
  }
  throw error;
}

function unwrapNotFoundFromCache(result) {
  if (result && result.__pokeApiNotFound === true) {
    throw new PokeApiError(result.message, 404, result.url);
  }
  return result;
}

// Camada de cache do servidor (Next.js "use cache" + React.cache) para reutilizar respostas
// entre visitas e evitar consultas repetidas na mesma requisição.
async function loadCachedCatalog() {
  "use cache";
  cacheLife("days");
  return getPokemonCatalog();
}

export const getServerPokemonCatalog = cache(loadCachedCatalog);

async function loadCachedPokemonSummary(slug) {
  "use cache";
  cacheLife("days");
  try {
    return await getPokemonSummary(slug);
  } catch (error) {
    return wrapNotFoundForCache(error);
  }
}

export const getServerPokemonSummary = cache(async (slug) =>
  unwrapNotFoundFromCache(await loadCachedPokemonSummary(slug)),
);

async function loadCachedPokemonDetail(slug, schemaVersion = DETAIL_CACHE_VERSION) {
  "use cache";
  cacheLife("hours");
  void schemaVersion;
  try {
    return await getPokemonDetail(slug);
  } catch (error) {
    return wrapNotFoundForCache(error);
  }
}

export const getServerPokemonDetail = cache(async (slug) =>
  unwrapNotFoundFromCache(await loadCachedPokemonDetail(slug, DETAIL_CACHE_VERSION)),
);

async function loadCachedPokedexPage(
  page,
  pageSize,
  search,
  type,
  generation,
  onlyNewInGeneration = false,
) {
  "use cache";
  cacheLife("hours");
  return queryPokedex({
    page,
    pageSize,
    search,
    type,
    generation,
    onlyNewInGeneration,
  });
}

export const getServerPokedexPage = cache(loadCachedPokedexPage);

async function loadCachedMoveDetail(slug) {
  "use cache";
  cacheLife("days");
  try {
    return await getMoveDetail(slug);
  } catch (error) {
    return wrapNotFoundForCache(error);
  }
}

export const getServerMoveDetail = cache(async (slug) =>
  unwrapNotFoundFromCache(await loadCachedMoveDetail(slug)),
);

async function loadCachedAbilityDetail(slug) {
  "use cache";
  cacheLife("days");
  try {
    return await getAbilityDetail(slug);
  } catch (error) {
    return wrapNotFoundForCache(error);
  }
}

export const getServerAbilityDetail = cache(async (slug) =>
  unwrapNotFoundFromCache(await loadCachedAbilityDetail(slug)),
);
