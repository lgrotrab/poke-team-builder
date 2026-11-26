import { AsyncCache } from "@/lib/lru-cache";
import { isFinalEvolutionInGeneration, isSpecialSpecies } from "@/lib/pokedex-evolution-index";
import { buildStrategicTeam, resolveFixedStarter } from "@/lib/team-builder-algorithm";
import {
  POKEMON_TYPES,
  getDefensiveMultiplier,
  getStabSuperEffectiveTargets,
} from "@/lib/type-chart";
import {
  getPlayableSlugsForGeneration,
  getPokemonCatalog,
  getPokemonSummariesBatch,
  getPokemonSummary,
  getSlugsForType,
} from "@/services/pokemon-service";

const TYPES_MAP_TTL_MS = 1000 * 60 * 60 * 24; // 24 horas
const FULL_HYDRATION_THRESHOLD = 110;
const RANDOM_MODE_HYDRATION_SAMPLE = 36;

const allTypesMapCache = new AsyncCache({
  maxEntries: 2,
  defaultTtlMs: TYPES_MAP_TTL_MS,
});

// Consulta os 18 endpoints de tipo ao mesmo tempo (uma vez por dia) para descobrir
// rapidamente os tipos de todos os Pokémon sem precisar baixar cada um individualmente
async function getAllPokemonTypesIndex() {
  return allTypesMapCache.getOrLoad("all-types-index", async () => {
    const sets = await Promise.all(
      POKEMON_TYPES.map(async (type) => ({
        type,
        slugs: await getSlugsForType(type),
      })),
    );

    const index = new Map();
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

// Nota rápida baseada apenas nos tipos para selecionar os candidatos mais promissores
// quando a geração tem centenas de Pokémon disponíveis
function scoreTypeUtility(types) {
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

// No modo aleatório, embaralha todos os Pokémon finais elegíveis antes de buscar os detalhes,
// garantindo que qualquer Pokémon da lista tenha exatamente a mesma chance de ser sorteado
function selectRandomCandidatesToHydrate(pool, requiredSlugs) {
  const selected = new Map();

  for (const item of pool) {
    if (requiredSlugs.has(item.entry.slug)) {
      selected.set(item.entry.slug, item.entry);
    }
  }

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

// Escolhe quais candidatos terão os status completos buscados na PokéAPI
function selectCandidatesToHydrate(pool, requiredSlugs, variationSeed, mode) {
  if (mode === "random") {
    return selectRandomCandidatesToHydrate(pool, requiredSlugs);
  }

  // Se o grupo já for pequeno (ex.: apenas novos da geração), carrega todos os elegíveis
  if (pool.length <= FULL_HYDRATION_THRESHOLD) {
    return pool.map((item) => item.entry);
  }

  const selected = new Map();

  const addCandidate = (item) => {
    if (!selected.has(item.entry.slug)) {
      selected.set(item.entry.slug, item.entry);
    }
  };

  for (const item of pool) {
    if (requiredSlugs.has(item.entry.slug)) {
      addCandidate(item);
    }
  }

  const rankBucket = (items) =>
    items.toSorted((a, b) => {
      const scoreA = scoreTypeUtility(a.types);
      const scoreB = scoreTypeUtility(b.types);
      if (Math.abs(scoreB - scoreA) > 0.5) {
        return scoreB - scoreA;
      }
      const rotA = (a.entry.nationalDexNumber + variationSeed * 37) % 1031;
      const rotB = (b.entry.nationalDexNumber + variationSeed * 37) % 1031;
      return rotB - rotA;
    });

  // Garante boas opções para o trio base (Água, Fogo e Planta)
  for (const coreType of ["water", "fire", "grass"]) {
    const bucket = rankBucket(pool.filter((item) => item.types.includes(coreType)));
    for (const item of bucket.slice(0, 24)) {
      addCandidate(item);
    }
  }

  // Garante representantes de todos os 18 tipos para cobrir qualquer fraqueza
  for (const type of POKEMON_TYPES) {
    const bucket = rankBucket(pool.filter((item) => item.types.includes(type)));
    for (const item of bucket.slice(0, 6)) {
      addCandidate(item);
    }
  }

  return Array.from(selected.values());
}

// Fluxo completo de geração de time: filtra as formas finais permitidas na geração,
// busca os status reais na PokéAPI em paralelo e executa o algoritmo de montagem
export async function generateStrategicTeam(request) {
  const { options, lockedSlots = [], variationSeed = 0 } = request;

  const [catalog, playableSlugs, typesIndex] = await Promise.all([
    getPokemonCatalog(),
    getPlayableSlugsForGeneration(options.generation),
    getAllPokemonTypesIndex(),
  ]);

  const catalogBySlug = new Map(catalog.map((entry) => [entry.slug, entry]));

  // Filtra apenas Pokémon na forma final permitidos pelas opções marcadas
  const eligiblePool = [];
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

  // Lista Pokémon que precisam obrigatoriamente ser carregados (inicial fixo e slots travados)
  const requiredSlugs = new Set();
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

  const summaryBySlug = new Map();
  for (const summary of hydratedCandidates) {
    summaryBySlug.set(summary.slug, summary);
  }
  for (const summary of extraSummaries) {
    if (summary) {
      summaryBySlug.set(summary.slug, summary);
    }
  }

  const resolvedLockedSlots = [];
  for (const locked of lockedSlots) {
    const primary = summaryBySlug.get(locked.slug);
    if (!primary) {
      continue;
    }

    const recommendations = (locked.recommendationSlugs ?? [locked.slug])
      .map((slug) => summaryBySlug.get(slug))
      .filter(Boolean);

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
