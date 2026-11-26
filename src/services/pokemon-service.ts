import { AsyncCache } from "@/lib/lru-cache";
import { isParadoxSpecies } from "@/lib/generations";
import { fetchPokeApi, mapWithConcurrency } from "@/services/pokeapi-client";
import {
  buildCatalogEntries,
  buildGenerationGameplayDiffs,
  detectSpecialFormFlags,
  extractIdFromUrl,
  extractRegionalFormOptions,
  mapRawAbilities,
  mapRawEncounters,
  mapRawEvolutionChain,
  mapRawMoves,
  mapRawPokemonToSummary,
} from "@/services/pokemon-mappers";
import type {
  NamedAPIResourceList,
  RawEvolutionChainResponse,
  RawGenerationResponse,
  RawLocationAreaEncounter,
  RawPokedexResponse,
  RawPokemonResponse,
  RawPokemonSpeciesResponse,
  RawTypeResponse,
  RawVersionGroupResponse,
} from "@/types/pokeapi";
import type {
  GenerationId,
  PaginatedPokemonResult,
  PokedexQueryParams,
  PokemonCatalogEntry,
  PokemonDetail,
  PokemonSummary,
  PokemonTypeName,
} from "@/types/pokemon";

const LONG_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const DETAIL_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const BATCH_CONCURRENCY = 12;

const catalogCache = new AsyncCache<PokemonCatalogEntry[]>({
  maxEntries: 2,
  defaultTtlMs: LONG_TTL_MS,
});

const summaryCache = new AsyncCache<PokemonSummary>({
  maxEntries: 1400,
  defaultTtlMs: LONG_TTL_MS,
});

const detailCache = new AsyncCache<PokemonDetail>({
  maxEntries: 400,
  defaultTtlMs: DETAIL_TTL_MS,
});

const typeSlugsCache = new AsyncCache<Set<string>>({
  maxEntries: 24,
  defaultTtlMs: LONG_TTL_MS,
});

const playableGenerationSlugsCache = new AsyncCache<Set<string>>({
  maxEntries: 12,
  defaultTtlMs: LONG_TTL_MS,
});

/**
 * Returns the complete National Pokédex catalog (Gen 1–9 + Alola/Galar/Hisui/Paldea
 * regional forms), sorted by National Pokédex number in a single cached request.
 */
export async function getPokemonCatalog(): Promise<PokemonCatalogEntry[]> {
  return catalogCache.getOrLoad("national-catalog", async () => {
    const list = await fetchPokeApi<NamedAPIResourceList>("/pokemon?limit=1500&offset=0", {
      ttlMs: LONG_TTL_MS,
    });
    return buildCatalogEntries(list.results);
  });
}

/**
 * Returns a lookup map from slug -> PokemonCatalogEntry for O(1) resolution.
 */
export async function getPokemonCatalogIndex(): Promise<Map<string, PokemonCatalogEntry>> {
  const catalog = await getPokemonCatalog();
  return new Map(catalog.map((entry) => [entry.slug, entry]));
}

/**
 * Returns the set of Pokémon slugs that have the given type.
 */
export async function getSlugsForType(type: PokemonTypeName): Promise<Set<string>> {
  return typeSlugsCache.getOrLoad(type, async () => {
    const data = await fetchPokeApi<RawTypeResponse>(`/type/${type}`, {
      ttlMs: LONG_TTL_MS,
    });
    return new Set(data.pokemon.map((entry) => entry.pokemon.name));
  });
}

/**
 * Returns the set of catalog slugs playable in a given generation.
 * - Gen 1–7: All species and regional forms introduced up to that generation were playable
 *   in the main series via National Dex / Poké Bank.
 * - Gen 8–9: Resolved dynamically from the generation's version-group Pokédexes in PokéAPI
 *   plus species newly introduced in that generation.
 */
export async function getPlayableSlugsForGeneration(
  generation: GenerationId,
): Promise<Set<string>> {
  return playableGenerationSlugsCache.getOrLoad(`gen-${generation}`, async () => {
    const catalog = await getPokemonCatalog();

    if (generation <= 7) {
      const slugs = new Set<string>();
      for (const entry of catalog) {
        if (entry.introducedGeneration <= generation) {
          slugs.add(entry.slug);
        }
      }
      return slugs;
    }

    const genData = await fetchPokeApi<RawGenerationResponse>(`/generation/${generation}`, {
      ttlMs: LONG_TTL_MS,
    });

    const versionGroups = await Promise.all(
      genData.version_groups.map((vg) =>
        fetchPokeApi<RawVersionGroupResponse>(vg.url, { ttlMs: LONG_TTL_MS }),
      ),
    );

    const pokedexUrls = new Set<string>();
    for (const vg of versionGroups) {
      for (const pokedex of vg.pokedexes) {
        pokedexUrls.add(pokedex.url);
      }
    }

    const pokedexes = await Promise.all(
      Array.from(pokedexUrls).map((url) =>
        fetchPokeApi<RawPokedexResponse>(url, { ttlMs: LONG_TTL_MS }),
      ),
    );

    const playableSpeciesIds = new Set<number>();
    for (const species of genData.pokemon_species) {
      playableSpeciesIds.add(extractIdFromUrl(species.url));
    }
    for (const pokedex of pokedexes) {
      for (const entry of pokedex.pokemon_entries) {
        playableSpeciesIds.add(extractIdFromUrl(entry.pokemon_species.url));
      }
    }

    const slugs = new Set<string>();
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

/**
 * Fetches and caches a single Pokémon summary (card data).
 */
export async function getPokemonSummary(
  idOrSlug: number | string,
  catalogEntry?: PokemonCatalogEntry,
): Promise<PokemonSummary> {
  const key = String(idOrSlug).toLowerCase();
  return summaryCache.getOrLoad(key, async () => {
    const raw = await fetchPokeApi<RawPokemonResponse>(`/pokemon/${key}`, {
      ttlMs: LONG_TTL_MS,
    });
    const summary = mapRawPokemonToSummary(raw, catalogEntry);
    summaryCache.set(String(summary.id), summary);
    summaryCache.set(summary.slug, summary);
    return summary;
  });
}

/**
 * Fetches multiple Pokémon summaries in parallel with controlled concurrency.
 */
export async function getPokemonSummariesBatch(
  entries: readonly PokemonCatalogEntry[],
): Promise<PokemonSummary[]> {
  return mapWithConcurrency(entries, BATCH_CONCURRENCY, (entry) =>
    getPokemonSummary(entry.slug, entry),
  );
}

/**
 * Paginated, cached Pokédex query supporting real-time search, type filtering,
 * and playable-in-generation filtering without sequential waterfalls.
 */
export async function queryPokedex(params: PokedexQueryParams): Promise<PaginatedPokemonResult> {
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

  const filtered: PokemonCatalogEntry[] = [];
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

/**
 * Fetches cached species metadata (used for details and Team Builder eligibility).
 */
export async function getPokemonSpecies(
  speciesIdOrSlug: number | string,
): Promise<RawPokemonSpeciesResponse> {
  const key = String(speciesIdOrSlug).toLowerCase();
  return fetchPokeApi<RawPokemonSpeciesResponse>(`/pokemon-species/${key}`, {
    ttlMs: LONG_TTL_MS,
  });
}

/**
 * Fetches cached evolution chain data by PokéAPI URL.
 */
export async function getEvolutionChainByUrl(url: string): Promise<RawEvolutionChainResponse> {
  return fetchPokeApi<RawEvolutionChainResponse>(url, {
    ttlMs: LONG_TTL_MS,
  });
}

/**
 * Fetches full detail payload for the Pokémon modal:
 * abilities, moves, evolution chain, encounter locations, generation gameplay
 * differences, regional form options, and Mega/Gigantamax badge flags.
 */
export async function getPokemonDetail(idOrSlug: number | string): Promise<PokemonDetail> {
  const key = String(idOrSlug).toLowerCase();

  return detailCache.getOrLoad(key, async () => {
    const [rawPokemon, catalogIndex] = await Promise.all([
      fetchPokeApi<RawPokemonResponse>(`/pokemon/${key}`, { ttlMs: DETAIL_TTL_MS }),
      getPokemonCatalogIndex(),
    ]);

    const catalogEntry = catalogIndex.get(rawPokemon.name);
    const summary = mapRawPokemonToSummary(rawPokemon, catalogEntry);

    const [species, rawEncounters] = await Promise.all([
      fetchPokeApi<RawPokemonSpeciesResponse>(rawPokemon.species.url, { ttlMs: LONG_TTL_MS }),
      fetchPokeApi<RawLocationAreaEncounter[]>(`/pokemon/${rawPokemon.id}/encounters`, {
        ttlMs: DETAIL_TTL_MS,
      }).catch(() => [] as RawLocationAreaEncounter[]),
    ]);

    const rawEvolutionChain = species.evolution_chain?.url
      ? await getEvolutionChainByUrl(species.evolution_chain.url).catch(() => null)
      : null;

    const moves = mapRawMoves(rawPokemon);
    const abilities = mapRawAbilities(rawPokemon);
    const { hasMegaEvolution, hasGigantamax } = detectSpecialFormFlags(species);

    const detail: PokemonDetail = {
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

    detailCache.set(String(detail.id), detail);
    detailCache.set(detail.slug, detail);
    return detail;
  });
}
