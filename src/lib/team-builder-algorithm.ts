import { GENERATION_BY_ID, isStarterFinalPokemon } from "@/lib/generations";
import {
  analyzeTeam,
  getAttackerProfile,
  getDefensiveMultiplier,
  getStabSuperEffectiveTargets,
} from "@/lib/type-chart";
import {
  POKEMON_TYPES,
  type GenerationId,
  type PokemonSummary,
  type PokemonTypeName,
} from "@/types/pokemon";
import type {
  CoreSlotRole,
  TeamAnalysis,
  TeamBuilderOptions,
  TeamSlotState,
} from "@/types/team-builder";

export const TEAM_SLOT_ROLES: readonly CoreSlotRole[] = [
  "water",
  "fire",
  "grass",
  "coverage",
  "coverage",
  "coverage",
] as const;

export const RECOMMENDATIONS_PER_SLOT = 3;

export interface LockedSlotInput {
  slotIndex: number;
  pokemon: PokemonSummary;
  recommendations?: PokemonSummary[];
  selectedIndex?: number;
}

export interface BuildTeamInput {
  candidates: readonly PokemonSummary[];
  options: TeamBuilderOptions;
  lockedSlots?: readonly LockedSlotInput[];
  /** Optional variation seed (0 = deterministic optimal, >0 = gentle tie-breaker jitter for rerolls). */
  variationSeed?: number;
  /** Optional RNG function for deterministic testing in random mode. */
  rng?: () => number;
}

export interface BuildTeamResult {
  slots: TeamSlotState[];
  analysis: TeamAnalysis;
}

/**
 * Resolves a starter slug (either base form like "charmander" or final form like "charizard")
 * to its final evolution slug and matching core slot index (0=water, 1=fire, 2=grass).
 */
export function resolveFixedStarter(
  generation: GenerationId,
  fixedStarterSlug: string | null,
): { finalSlug: string; role: "water" | "fire" | "grass"; slotIndex: number } | null {
  if (!fixedStarterSlug) {
    return null;
  }

  const normalized = fixedStarterSlug.trim().toLowerCase();
  const genMeta = GENERATION_BY_ID.get(generation);
  if (!genMeta) {
    return null;
  }

  if (
    normalized === genMeta.starterBaseSlugs.water ||
    normalized === genMeta.starterFinalSlugs.water
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.water, role: "water", slotIndex: 0 };
  }
  if (
    normalized === genMeta.starterBaseSlugs.fire ||
    normalized === genMeta.starterFinalSlugs.fire
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.fire, role: "fire", slotIndex: 1 };
  }
  if (
    normalized === genMeta.starterBaseSlugs.grass ||
    normalized === genMeta.starterFinalSlugs.grass
  ) {
    return { finalSlug: genMeta.starterFinalSlugs.grass, role: "grass", slotIndex: 2 };
  }

  return null;
}

/**
 * Deterministic lightweight hash for controlled reroll variation without sacrificing quality.
 */
function deterministicJitter(slug: string, seed: number): number {
  if (seed <= 0) {
    return 0;
  }
  let hash = seed * 2654435761;
  for (let i = 0; i < slug.length; i += 1) {
    hash = Math.imul(hash ^ slug.charCodeAt(i), 16777619);
  }
  const normalized = ((hash >>> 0) % 1000) / 1000;
  return normalized * 8;
}

/**
 * Computes a strategic fitness score for adding `candidate` to `currentTeam`.
 * Balances:
 * 1. Defensive coverage of uncovered/heavy team weaknesses & avoiding stacked weaknesses
 * 2. Offensive STAB super-effective type coverage & type diversity
 * 3. Base Stat Total (BST)
 * 4. Physical vs Special attacker variation
 */
export function scoreCandidateForTeam(
  candidate: PokemonSummary,
  currentTeam: readonly PokemonSummary[],
  role: CoreSlotRole,
  variationSeed = 0,
): number {
  let score = 0;

  // 1. Defensive synergy against all 18 attacking types
  for (const attackingType of POKEMON_TYPES) {
    let weakCount = 0;
    let resistCount = 0;
    let immuneCount = 0;

    for (const member of currentTeam) {
      const m = getDefensiveMultiplier(attackingType, member.types);
      if (m === 0) {
        immuneCount += 1;
      } else if (m < 1) {
        resistCount += 1;
      } else if (m > 1) {
        weakCount += 1;
      }
    }

    const candidateMult = getDefensiveMultiplier(attackingType, candidate.types);
    const isUncoveredWeakness = weakCount > 0 && resistCount + immuneCount === 0;
    const isHeavyWeakness = weakCount >= 2 && resistCount + immuneCount < weakCount;

    if (isUncoveredWeakness || isHeavyWeakness) {
      const urgencyMultiplier = isUncoveredWeakness ? 1.2 : 1;
      if (candidateMult === 0) {
        score += 15 * urgencyMultiplier;
      } else if (candidateMult <= 0.25) {
        score += 12 * urgencyMultiplier;
      } else if (candidateMult <= 0.5) {
        score += 10 * urgencyMultiplier;
      }
    } else if (resistCount + immuneCount === 0) {
      // Reward broadening general team resistances
      if (candidateMult === 0) {
        score += 4.5;
      } else if (candidateMult < 1) {
        score += 2.5;
      }
    }

    // Penalize stacking weaknesses
    if (candidateMult >= 4) {
      score -= weakCount > 0 ? 18 : 8;
    } else if (candidateMult > 1) {
      if (weakCount >= 2) {
        score -= 12;
      } else if (weakCount === 1 && resistCount + immuneCount === 0) {
        score -= 6.5;
      } else {
        score -= 1.5;
      }
    }
  }

  // 2. Offensive STAB coverage & type diversity
  const existingOffensiveTargets = new Set<PokemonTypeName>();
  const existingTeamTypes = new Set<PokemonTypeName>();

  for (const member of currentTeam) {
    for (const type of member.types) {
      existingTeamTypes.add(type);
    }
    for (const target of getStabSuperEffectiveTargets(member.types)) {
      existingOffensiveTargets.add(target);
    }
  }

  let newOffensiveCount = 0;
  for (const target of getStabSuperEffectiveTargets(candidate.types)) {
    if (!existingOffensiveTargets.has(target)) {
      newOffensiveCount += 1;
    }
  }
  score += Math.min(newOffensiveCount * 4.2, 24);

  // Encourage type diversity (especially in coverage slots)
  let overlappingTypes = 0;
  for (const type of candidate.types) {
    if (existingTeamTypes.has(type)) {
      overlappingTypes += 1;
    }
  }
  if (role === "coverage") {
    score -= overlappingTypes * 5.5;
  } else if (overlappingTypes > 0) {
    score -= overlappingTypes * 3;
  }

  // Mild bonus for dual-type Pokémon bringing extra utility
  if (candidate.types.length === 2) {
    score += 3.5;
  }

  // 3. Base Stat Total (BST) quality
  score += ((candidate.bst - 360) / 240) * 28;

  // 4. Physical vs Special attacker variation
  let physicalCount = 0;
  let specialCount = 0;
  for (const member of currentTeam) {
    const profile = getAttackerProfile(member);
    if (profile === "physical") {
      physicalCount += 1;
    } else if (profile === "special") {
      specialCount += 1;
    }
  }

  const candidateProfile = getAttackerProfile(candidate);
  if (physicalCount > specialCount) {
    if (candidateProfile === "special") {
      score += 11;
    } else if (candidateProfile === "mixed") {
      score += 4;
    } else {
      score -= 4.5;
    }
  } else if (specialCount > physicalCount) {
    if (candidateProfile === "physical") {
      score += 11;
    } else if (candidateProfile === "mixed") {
      score += 4;
    } else {
      score -= 4.5;
    }
  } else if (candidateProfile === "mixed") {
    score += 3;
  }

  // Reward strong offensive presence (Attack or Sp. Atk >= 95)
  const peakOffense = Math.max(candidate.stats.attack, candidate.stats.specialAttack);
  if (peakOffense >= 110) {
    score += 4;
  } else if (peakOffense >= 95) {
    score += 2;
  }

  return score + deterministicJitter(candidate.slug, variationSeed);
}

function matchesSlotRole(pokemon: PokemonSummary, role: CoreSlotRole): boolean {
  if (role === "coverage" || role === "random") {
    return true;
  }
  return pokemon.types.includes(role);
}

function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }
  return copy;
}

/**
 * Builds a truly random 6-Pokémon final-stage team (no forced Water/Fire/Grass slots),
 * still honoring locked slots, optional fixed starter, no duplicate species across primary
 * picks, and 3 unique random clickable recommendations per unlocked slot.
 */
function buildRandomTeam(input: BuildTeamInput): BuildTeamResult {
  const { candidates, options, lockedSlots = [], rng = Math.random } = input;

  const candidateBySlug = new Map<string, PokemonSummary>();
  for (const candidate of candidates) {
    if (!candidateBySlug.has(candidate.slug)) {
      candidateBySlug.set(candidate.slug, candidate);
    }
  }
  const shuffledPool = shuffleWithRng(Array.from(candidateBySlug.values()), rng);

  const slotStates: Array<TeamSlotState | null> = Array.from({ length: 6 }, () => null);
  const usedPrimarySpeciesIds = new Set<number>();
  let starterUsedInPrimary = false;

  // Preserve locked slots untouched
  for (const locked of lockedSlots) {
    if (locked.slotIndex < 0 || locked.slotIndex >= 6) {
      continue;
    }
    const recommendations =
      locked.recommendations && locked.recommendations.length > 0
        ? locked.recommendations
        : [locked.pokemon];
    const safeSelectedIndex =
      locked.selectedIndex !== undefined &&
      locked.selectedIndex >= 0 &&
      locked.selectedIndex < recommendations.length
        ? locked.selectedIndex
        : 0;

    const activeLocked = recommendations[safeSelectedIndex];
    slotStates[locked.slotIndex] = {
      slotIndex: locked.slotIndex,
      role: "random",
      locked: true,
      selectedIndex: safeSelectedIndex,
      recommendations,
    };
    usedPrimarySpeciesIds.add(activeLocked.nationalDexNumber);
    if (isStarterFinalPokemon(activeLocked)) {
      starterUsedInPrimary = true;
    }
  }

  // Honor optional fixed starter in first unlocked slot (respecting 1-starter limit if another starter is locked)
  const fixedStarter = resolveFixedStarter(options.generation, options.fixedStarterSlug);
  if (fixedStarter && !(options.limitOneStarter && starterUsedInPrimary)) {
    const starterPokemon = candidateBySlug.get(fixedStarter.finalSlug);
    const targetSlotIndex = slotStates.findIndex((slot) => slot === null);
    if (
      starterPokemon &&
      targetSlotIndex !== -1 &&
      !usedPrimarySpeciesIds.has(starterPokemon.nationalDexNumber)
    ) {
      slotStates[targetSlotIndex] = {
        slotIndex: targetSlotIndex,
        role: fixedStarter.role,
        locked: false,
        selectedIndex: 0,
        recommendations: [starterPokemon],
      };
      usedPrimarySpeciesIds.add(starterPokemon.nationalDexNumber);
      if (isStarterFinalPokemon(starterPokemon)) {
        starterUsedInPrimary = true;
      }
    }
  }

  // Pick truly random primary Pokémon for all remaining unlocked slots
  for (let slotIndex = 0; slotIndex < 6; slotIndex += 1) {
    if (slotStates[slotIndex] !== null) {
      continue;
    }

    const disallowStarter = options.limitOneStarter && starterUsedInPrimary;
    let picked =
      shuffledPool.find(
        (candidate) =>
          !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
          !(disallowStarter && isStarterFinalPokemon(candidate)),
      ) ?? null;

    if (!picked) {
      picked =
        shuffledPool.find((candidate) => !usedPrimarySpeciesIds.has(candidate.nationalDexNumber)) ??
        null;
    }

    if (!picked) {
      slotStates[slotIndex] = {
        slotIndex,
        role: "random",
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
      continue;
    }

    slotStates[slotIndex] = {
      slotIndex,
      role: "random",
      locked: false,
      selectedIndex: 0,
      recommendations: [picked],
    };
    usedPrimarySpeciesIds.add(picked.nationalDexNumber);
    if (isStarterFinalPokemon(picked)) {
      starterUsedInPrimary = true;
    }
  }

  // Fill 2 additional unique random recommendations per unlocked slot
  const usedAlternativeSlugs = new Set<string>();
  for (const slot of slotStates) {
    const active = slot?.recommendations[slot.selectedIndex];
    if (active) {
      usedAlternativeSlugs.add(active.slug);
    }
  }

  const finalSlots: TeamSlotState[] = slotStates.map((slot, slotIndex) => {
    if (!slot) {
      return {
        slotIndex,
        role: "random",
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
    }

    if (slot.locked || slot.recommendations.length === 0) {
      return slot;
    }

    const primaryPick = slot.recommendations[0];
    const recommendations: PokemonSummary[] = [primaryPick];
    const slotSpeciesSet = new Set<number>([primaryPick.nationalDexNumber]);

    const otherHasStarter = slotStates.some((otherSlot, idx) => {
      if (idx === slotIndex || !otherSlot) {
        return false;
      }
      const otherMember = otherSlot.recommendations[otherSlot.selectedIndex];
      return otherMember ? isStarterFinalPokemon(otherMember) : false;
    });
    const disallowStarterAlt = options.limitOneStarter && otherHasStarter;

    const strictAlts = shuffledPool.filter(
      (candidate) =>
        candidate.slug !== primaryPick.slug &&
        !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
        !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
    );
    const baseAlts =
      strictAlts.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? strictAlts
        : shuffledPool.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber),
          );
    const altCandidates = shuffleWithRng(baseAlts, rng);

    // Prefer candidates not already shown as alternatives in other slots
    const prioritized = [
      ...altCandidates.filter((c) => !usedAlternativeSlugs.has(c.slug)),
      ...altCandidates.filter((c) => usedAlternativeSlugs.has(c.slug)),
    ];

    for (const candidate of prioritized) {
      if (recommendations.length >= RECOMMENDATIONS_PER_SLOT) {
        break;
      }
      if (slotSpeciesSet.has(candidate.nationalDexNumber)) {
        continue;
      }
      recommendations.push(candidate);
      slotSpeciesSet.add(candidate.nationalDexNumber);
      usedAlternativeSlugs.add(candidate.slug);
    }

    return {
      ...slot,
      recommendations,
    };
  });

  const activeTeam = finalSlots
    .map((slot) => slot.recommendations[slot.selectedIndex])
    .filter((member): member is PokemonSummary => member !== undefined);

  return {
    slots: finalSlots,
    analysis: analyzeTeam(activeTeam),
  };
}

/**
 * Generates a 6-Pokémon final-stage team:
 * - "optimized": 1 Water, 1 Fire, 1 Grass + 3 Coverage prioritizing weakness coverage, BST & attacker balance.
 * - "random": 6 truly random final-stage Pokémon with 3 random clickable recommendations per slot.
 */
export function buildStrategicTeam(input: BuildTeamInput): BuildTeamResult {
  if (input.options.mode === "random") {
    return buildRandomTeam(input);
  }

  const { candidates, options, lockedSlots = [], variationSeed = 0 } = input;

  // Deduplicate candidates by slug while keeping quick lookup
  const candidateBySlug = new Map<string, PokemonSummary>();
  for (const candidate of candidates) {
    if (!candidateBySlug.has(candidate.slug)) {
      candidateBySlug.set(candidate.slug, candidate);
    }
  }
  const uniqueCandidates = Array.from(candidateBySlug.values());

  const slotStates: Array<TeamSlotState | null> = Array.from({ length: 6 }, () => null);
  const usedPrimarySpeciesIds = new Set<number>();
  let starterUsedInPrimary = false;

  // Step 1: Apply locked slots first
  for (const locked of lockedSlots) {
    if (locked.slotIndex < 0 || locked.slotIndex >= 6) {
      continue;
    }
    const role = TEAM_SLOT_ROLES[locked.slotIndex];
    const recommendations =
      locked.recommendations && locked.recommendations.length > 0
        ? locked.recommendations
        : [locked.pokemon];
    const safeSelectedIndex =
      locked.selectedIndex !== undefined &&
      locked.selectedIndex >= 0 &&
      locked.selectedIndex < recommendations.length
        ? locked.selectedIndex
        : 0;

    const activeLocked = recommendations[safeSelectedIndex];
    slotStates[locked.slotIndex] = {
      slotIndex: locked.slotIndex,
      role,
      locked: true,
      selectedIndex: safeSelectedIndex,
      recommendations,
    };
    usedPrimarySpeciesIds.add(activeLocked.nationalDexNumber);
    if (isStarterFinalPokemon(activeLocked)) {
      starterUsedInPrimary = true;
    }
  }

  const getCurrentPrimaryTeam = (): PokemonSummary[] => {
    const team: PokemonSummary[] = [];
    for (const slot of slotStates) {
      if (slot && slot.recommendations[slot.selectedIndex]) {
        team.push(slot.recommendations[slot.selectedIndex]);
      }
    }
    return team;
  };

  // Step 2: Pin fixed starter in its core slot (unless that slot is locked or another starter is locked under limit)
  const fixedStarter = resolveFixedStarter(options.generation, options.fixedStarterSlug);
  const pinnedPrimarySlugBySlot = new Map<number, string>();

  if (
    fixedStarter &&
    slotStates[fixedStarter.slotIndex] === null &&
    !(options.limitOneStarter && starterUsedInPrimary)
  ) {
    const starterPokemon = candidateBySlug.get(fixedStarter.finalSlug);
    if (starterPokemon && !usedPrimarySpeciesIds.has(starterPokemon.nationalDexNumber)) {
      slotStates[fixedStarter.slotIndex] = {
        slotIndex: fixedStarter.slotIndex,
        role: fixedStarter.role,
        locked: false,
        selectedIndex: 0,
        recommendations: [starterPokemon],
      };
      usedPrimarySpeciesIds.add(starterPokemon.nationalDexNumber);
      pinnedPrimarySlugBySlot.set(fixedStarter.slotIndex, starterPokemon.slug);
      if (isStarterFinalPokemon(starterPokemon)) {
        starterUsedInPrimary = true;
      }
    }
  }

  // Step 3: Fill unlocked primary slots in order (Water, Fire, Grass, Coverage 1..3)
  for (let slotIndex = 0; slotIndex < 6; slotIndex += 1) {
    if (slotStates[slotIndex] !== null) {
      continue;
    }

    const role = TEAM_SLOT_ROLES[slotIndex];
    const currentTeam = getCurrentPrimaryTeam();
    const disallowStarter = options.limitOneStarter && starterUsedInPrimary;

    // Try strict role + starter-limit match first, with graceful fallbacks if pool is tiny
    const roleMatchesStrict = uniqueCandidates.filter(
      (candidate) =>
        !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
        matchesSlotRole(candidate, role) &&
        !(disallowStarter && isStarterFinalPokemon(candidate)),
    );
    const roleMatchesRelaxed =
      roleMatchesStrict.length > 0
        ? roleMatchesStrict
        : uniqueCandidates.filter(
            (candidate) =>
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
              matchesSlotRole(candidate, role),
          );
    const eligible =
      roleMatchesRelaxed.length > 0
        ? roleMatchesRelaxed
        : uniqueCandidates.filter(
            (candidate) =>
              !usedPrimarySpeciesIds.has(candidate.nationalDexNumber) &&
              !(disallowStarter && isStarterFinalPokemon(candidate)),
          );
    const finalEligible =
      eligible.length > 0
        ? eligible
        : uniqueCandidates.filter(
            (candidate) => !usedPrimarySpeciesIds.has(candidate.nationalDexNumber),
          );

    if (finalEligible.length === 0) {
      slotStates[slotIndex] = {
        slotIndex,
        role,
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
      continue;
    }

    const ranked = finalEligible
      .map((candidate) => ({
        candidate,
        score: scoreCandidateForTeam(candidate, currentTeam, role, variationSeed),
      }))
      .toSorted((a, b) => b.score - a.score || b.candidate.bst - a.candidate.bst);

    const primaryPick = ranked[0].candidate;
    slotStates[slotIndex] = {
      slotIndex,
      role,
      locked: false,
      selectedIndex: 0,
      recommendations: [primaryPick],
    };
    usedPrimarySpeciesIds.add(primaryPick.nationalDexNumber);
    if (isStarterFinalPokemon(primaryPick)) {
      starterUsedInPrimary = true;
    }
  }

  // Step 4: Populate up to 3 clickable recommendations per unlocked slot,
  // scoring alternatives against the other 5 primary teammates for true real-time synergy.
  const usedAlternativeSlugs = new Set<string>();
  for (const slot of slotStates) {
    if (slot && slot.recommendations[slot.selectedIndex]) {
      usedAlternativeSlugs.add(slot.recommendations[slot.selectedIndex].slug);
    }
  }

  const finalSlots: TeamSlotState[] = slotStates.map((slot, slotIndex) => {
    const role = TEAM_SLOT_ROLES[slotIndex];
    if (!slot) {
      return {
        slotIndex,
        role,
        locked: false,
        selectedIndex: 0,
        recommendations: [],
      };
    }

    if (slot.locked) {
      return slot;
    }

    const primaryPick = slot.recommendations[0];
    if (!primaryPick) {
      return slot;
    }

    const otherTeammates: PokemonSummary[] = [];
    const otherSpeciesIds = new Set<number>();
    for (let i = 0; i < slotStates.length; i += 1) {
      if (i === slotIndex) {
        continue;
      }
      const otherSlot = slotStates[i];
      const otherMember = otherSlot?.recommendations[otherSlot.selectedIndex];
      if (otherMember) {
        otherTeammates.push(otherMember);
        otherSpeciesIds.add(otherMember.nationalDexNumber);
      }
    }

    const otherHasStarter = otherTeammates.some((member) => isStarterFinalPokemon(member));
    const disallowStarterAlt = options.limitOneStarter && otherHasStarter;

    const altPoolStrict = uniqueCandidates.filter(
      (candidate) =>
        candidate.slug !== primaryPick.slug &&
        candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
        !otherSpeciesIds.has(candidate.nationalDexNumber) &&
        matchesSlotRole(candidate, role) &&
        !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
    );

    const altPoolRoleRelaxed =
      altPoolStrict.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? altPoolStrict
        : uniqueCandidates.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
              !otherSpeciesIds.has(candidate.nationalDexNumber) &&
              !(disallowStarterAlt && isStarterFinalPokemon(candidate)),
          );

    const altPool =
      altPoolRoleRelaxed.length >= RECOMMENDATIONS_PER_SLOT - 1
        ? altPoolRoleRelaxed
        : uniqueCandidates.filter(
            (candidate) =>
              candidate.slug !== primaryPick.slug &&
              candidate.nationalDexNumber !== primaryPick.nationalDexNumber &&
              !otherSpeciesIds.has(candidate.nationalDexNumber),
          );

    const rankedAlts = altPool
      .map((candidate) => {
        // Mild penalty if already used as an alternative in another slot to maximize variety
        const reusePenalty = usedAlternativeSlugs.has(candidate.slug) ? -12 : 0;
        const score =
          scoreCandidateForTeam(candidate, otherTeammates, role, variationSeed) + reusePenalty;
        return { candidate, score };
      })
      .toSorted((a, b) => b.score - a.score || b.candidate.bst - a.candidate.bst);

    const recommendations: PokemonSummary[] = [primaryPick];
    const slotSpeciesSet = new Set<number>([primaryPick.nationalDexNumber]);

    for (const item of rankedAlts) {
      if (recommendations.length >= RECOMMENDATIONS_PER_SLOT) {
        break;
      }
      if (slotSpeciesSet.has(item.candidate.nationalDexNumber)) {
        continue;
      }
      recommendations.push(item.candidate);
      slotSpeciesSet.add(item.candidate.nationalDexNumber);
      usedAlternativeSlugs.add(item.candidate.slug);
    }

    // Preserve fixed starter at index 0
    const pinnedSlug = pinnedPrimarySlugBySlot.get(slotIndex);
    const selectedIndex =
      pinnedSlug !== undefined
        ? Math.max(
            0,
            recommendations.findIndex((rec) => rec.slug === pinnedSlug),
          )
        : 0;

    return {
      slotIndex,
      role,
      locked: false,
      selectedIndex,
      recommendations,
    };
  });

  const activeTeam = finalSlots
    .map((slot) => slot.recommendations[slot.selectedIndex])
    .filter((member): member is PokemonSummary => member !== undefined);

  return {
    slots: finalSlots,
    analysis: analyzeTeam(activeTeam),
  };
}
