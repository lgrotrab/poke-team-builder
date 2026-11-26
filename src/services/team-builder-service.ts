import { AsyncCache } from "@/lib/lru-cache";
import { isFinalEvolutionInGeneration, isSpecialSpecies } from "@/lib/pokedex-evolution-index";
import {
  buildStrategicTeam,
  resolveFixedStarter,
  type LockedSlotInput,
} from "@/lib/team-builder-algorithm";
import { getDefensiveMultiplier, getStabSuperEffectiveTargets } from "@/lib/type-chart";
import {
  getPlayableSlugsForGeneration,
  getPokemonCatalog,
  getPokemonSummariesBatch,
  getPokemonSummary,
  getSlugsForType,
} from "@/services/pokemon-service";
import {
  POKEMON_TYPES,
  type PokemonCatalogEntry,
  type PokemonSummary,
  type PokemonTypeName,
} from "@/types/pokemon";
import type { TeamAnalysis, TeamBuilderOptions, TeamSlotState } from "@/types/team-builder";

const TYPES_MAP_TTL_MS = 1000 * 60 * 60 * 24; // 24 hours
const FULL_HYDRATION_THRESHOLD = 110;
const RANDOM_MODE_HYDRATION_SAMPLE = 36;

const allTypesMapCache = new AsyncCache<Map<string, PokemonTypeName[]>>({
  maxEntries: 2,
  defaultTtlMs: TYPES_MAP_TTL_MS,
});

interface TypedCatalogCandidate {
  entry: PokemonCatalogEntry;
  types: PokemonTypeName[];
}

export interface LockedSlotRequest {
  slotIndex: number;
  slug: string;
  recommendationSlugs?: string[];
  selectedIndex?: number;
}

export interface GenerateTeamRequest {
  options: TeamBuilderOptions;
  lockedSlots?: LockedSlotRequest[];
  variationSeed?: number;
}

export interface GenerateTeamResponse {
  slots: TeamSlotState[];
  analysis: TeamAnalysis;
  eligiblePoolCount: number;
}

/**
 * Fetches all 18 PokéAPI /type/{type} endpoints in parallel once (24h cache) to
 * build a complete slug -> PokemonTypeName[] index in ~250ms cold / 0ms warm.
 */
async function getAllPokemonTypesIndex(): Promise<Map<string, PokemonTypeName[]>> {
  return allTypesMapCache.getOrLoad("all-types-index", async () => {
    const sets = await Promise.all(
      POKEMON_TYPES.map(async (type) => ({
        type,
        slugs: await getSlugsForType(type),
      })),
    );

    const index = new Map<string, PokemonTypeName[]>();
    for (const { type, slugs } of sets) {
      for (const slug of slugs) {
        const existing = index.get(slug);
        if (existing) {
          existing.push(type);
        } else {
          index.set(slug, [type]);
        }
      }
    }

    return index;
  });
}

/**
 * Computes a fast type-only defensive+offensive utility score used to narrow
 * very large pools (300+ Pokémon) to the strongest diverse subset before hydrating
 * full stats from PokéAPI.
 */
function scoreTypeUtility(types: readonly PokemonTypeName[]): number {
  let resistScore = 0;
  let weaknessPenalty = 0;

  for (const attackingType of POKEMON_TYPES) {
    const mult = getDefensiveMultiplier(attackingType, types);
    if (mult === 0) {
      resistScore += 3.5;
    } else if (mult < 1) {
      resistScore += 2;
    } else if (mult >= 4) {
      weaknessPenalty += 5;
    } else if (mult > 1) {
      weaknessPenalty += 2;
    }
  }

  const offensiveTargets = getStabSuperEffectiveTargets(types).length;
  const dualTypeBonus = types.length === 2 ? 3 : 0;

  return resistScore + offensiveTargets * 1.4 + dualTypeBonus - weaknessPenalty;
}

function selectRandomCandidatesToHydrate(
  pool: readonly TypedCatalogCandidate[],
  requiredSlugs: ReadonlySet<string>,
): PokemonCatalogEntry[] {
  const selected = new Map<string, PokemonCatalogEntry>();

  for (const item of pool) {
    if (requiredSlugs.has(item.entry.slug)) {
      selected.set(item.entry.slug, item.entry);
    }
  }

  // Uniform Fisher-Yates shuffle over the entire eligible final-stage pool
  const remaining = pool.filter((item) => !selected.has(item.entry.slug));
  for (let i = remaining.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = remaining[i];
    remaining[i] = remaining[j];
    remaining[j] = temp;
  }

  for (const item of remaining) {
    if (selected.size >= RANDOM_MODE_HYDRATION_SAMPLE + requiredSlugs.size) {
      break;
    }
    selected.set(item.entry.slug, item.entry);
  }

  return Array.from(selected.values());
}

/**
 * Selects a balanced, high-diversity subset of eligible candidates to hydrate with full stats.
 * For small pools (<= 110, e.g. Gen 1 or "onlyNewInGeneration"), hydrates 100% of eligible Pokémon.
 * For large pools (e.g. Gen 9 playable ~340 finals), guarantees strong representation across
 * Water, Fire, Grass, all 18 types, and regional/newer forms so cold generation stays fast.
 */
function selectCandidatesToHydrate(
  pool: readonly TypedCatalogCandidate[],
  requiredSlugs: ReadonlySet<string>,
  variationSeed: number,
  mode: TeamBuilderOptions["mode"],
): PokemonCatalogEntry[] {
  if (mode === "random") {
    return selectRandomCandidatesToHydrate(pool, requiredSlugs);
  }

  if (pool.length <= FULL_HYDRATION_THRESHOLD) {
    return pool.map((item) => item.entry);
  }

  const selected = new Map<string, PokemonCatalogEntry>();

  const addCandidate = (item: TypedCatalogCandidate) => {
    if (!selected.has(item.entry.slug)) {
      selected.set(item.entry.slug, item.entry);
    }
  };

  // Always include fixed starter & locked Pokémon
  for (const item of pool) {
    if (requiredSlugs.has(item.entry.slug)) {
      addCandidate(item);
    }
  }

  const rankBucket = (items: TypedCatalogCandidate[]) =>
    items.toSorted((a, b) => {
      const scoreA = scoreTypeUtility(a.types);
      const scoreB = scoreTypeUtility(b.types);
      if (Math.abs(scoreB - scoreA) > 0.5) {
        return scoreB - scoreA;
      }
      // Rotate tie-breakers gently when user requests a new reroll
      const rotA = (a.entry.nationalDexNumber + variationSeed * 37) % 1031;
      const rotB = (b.entry.nationalDexNumber + variationSeed * 37) % 1031;
      return rotB - rotA;
    });

  // Core Water / Fire / Grass buckets (up to 24 each)
  for (const coreType of ["water", "fire", "grass"] as const) {
    const bucket = rankBucket(pool.filter((item) => item.types.includes(coreType)));
    for (const item of bucket.slice(0, 24)) {
      addCandidate(item);
    }
  }

  // Ensure every single one of the 18 types has top representatives for weakness coverage
  for (const type of POKEMON_TYPES) {
    const bucket = rankBucket(pool.filter((item) => item.types.includes(type)));
    for (const item of bucket.slice(0, 6)) {
      addCandidate(item);
    }
  }

  return Array.from(selected.values());
}

/**
 * End-to-end Team Builder service: resolves generation rules, filters final-stage
 * and Legendary/Mythical/Paradox eligibility, hydrates real PokéAPI stats in parallel,
 * and computes the optimal 6-slot strategic team.
 */
export async function generateStrategicTeam(
  request: GenerateTeamRequest,
): Promise<GenerateTeamResponse> {
  const { options, lockedSlots = [], variationSeed = 0 } = request;

  const [catalog, playableSlugs, typesIndex] = await Promise.all([
    getPokemonCatalog(),
    getPlayableSlugsForGeneration(options.generation),
    getAllPokemonTypesIndex(),
  ]);

  const catalogBySlug = new Map<string, PokemonCatalogEntry>(
    catalog.map((entry) => [entry.slug, entry]),
  );

  // Filter catalog to eligible final-stage Pokémon for the selected options
  const eligiblePool: TypedCatalogCandidate[] = [];
  for (const entry of catalog) {
    if (!playableSlugs.has(entry.slug)) {
      continue;
    }
    if (options.onlyNewInGeneration && entry.introducedGeneration !== options.generation) {
      continue;
    }
    if (!isFinalEvolutionInGeneration(entry, options.generation)) {
      continue;
    }
    if (!options.includeSpecial && isSpecialSpecies(entry.nationalDexNumber)) {
      continue;
    }
    const types = typesIndex.get(entry.slug);
    if (!types || types.length === 0) {
      continue;
    }

    eligiblePool.push({ entry, types });
  }

  // Collect slugs that must definitely be hydrated (fixed starter + locked slots)
  const requiredSlugs = new Set<string>();
  const fixedStarter = resolveFixedStarter(options.generation, options.fixedStarterSlug);
  if (fixedStarter) {
    requiredSlugs.add(fixedStarter.finalSlug);
  }
  for (const locked of lockedSlots) {
    requiredSlugs.add(locked.slug);
    for (const recSlug of locked.recommendationSlugs ?? []) {
      requiredSlugs.add(recSlug);
    }
  }

  const entriesToHydrate = selectCandidatesToHydrate(
    eligiblePool,
    requiredSlugs,
    variationSeed,
    options.mode,
  );

  // Hydrate candidates and any locked Pokémon not in the filtered pool (e.g., if user changed filters while locked)
  const hydratedSlugSet = new Set(entriesToHydrate.map((entry) => entry.slug));
  const extraLockedSlugs = Array.from(requiredSlugs).filter((slug) => !hydratedSlugSet.has(slug));

  const [hydratedCandidates, extraSummaries] = await Promise.all([
    getPokemonSummariesBatch(entriesToHydrate),
    Promise.all(
      extraLockedSlugs.map((slug) =>
        getPokemonSummary(slug, catalogBySlug.get(slug)).catch(() => null),
      ),
    ),
  ]);

  const summaryBySlug = new Map<string, PokemonSummary>();
  for (const summary of hydratedCandidates) {
    summaryBySlug.set(summary.slug, summary);
  }
  for (const summary of extraSummaries) {
    if (summary) {
      summaryBySlug.set(summary.slug, summary);
    }
  }

  const resolvedLockedSlots: LockedSlotInput[] = [];
  for (const locked of lockedSlots) {
    const primary = summaryBySlug.get(locked.slug);
    if (!primary) {
      continue;
    }

    const recommendations = (locked.recommendationSlugs ?? [locked.slug])
      .map((slug) => summaryBySlug.get(slug))
      .filter((item): item is PokemonSummary => item !== undefined);

    resolvedLockedSlots.push({
      slotIndex: locked.slotIndex,
      pokemon: primary,
      recommendations: recommendations.length > 0 ? recommendations : [primary],
      selectedIndex: locked.selectedIndex,
    });
  }

  const result = buildStrategicTeam({
    candidates: hydratedCandidates,
    options,
    lockedSlots: resolvedLockedSlots,
    variationSeed,
  });

  return {
    slots: result.slots,
    analysis: result.analysis,
    eligiblePoolCount: eligiblePool.length,
  };
}
