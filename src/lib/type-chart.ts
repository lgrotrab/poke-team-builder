import { POKEMON_TYPES, type PokemonSummary, type PokemonTypeName } from "@/types/pokemon";
import type { AttackerProfile, TeamAnalysis, TypeDefenseSummary } from "@/types/team-builder";

/**
 * Standard 18-type effectiveness chart: ATTACKING_TYPE -> { DEFENDING_TYPE: multiplier }.
 * Omitted pairs default to 1 (neutral).
 */
const TYPE_EFFECTIVENESS_OVERRIDES: Record<
  PokemonTypeName,
  Partial<Record<PokemonTypeName, number>>
> = {
  normal: { rock: 0.5, ghost: 0, steel: 0.5 },
  fire: { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water: { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass: {
    fire: 0.5,
    water: 2,
    grass: 0.5,
    poison: 0.5,
    ground: 2,
    flying: 0.5,
    bug: 0.5,
    rock: 2,
    dragon: 0.5,
    steel: 0.5,
  },
  ice: { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: {
    normal: 2,
    ice: 2,
    poison: 0.5,
    flying: 0.5,
    psychic: 0.5,
    bug: 0.5,
    rock: 2,
    ghost: 0,
    dark: 2,
    steel: 2,
    fairy: 0.5,
  },
  poison: { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground: { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying: { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic: { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug: {
    fire: 0.5,
    grass: 2,
    fighting: 0.5,
    poison: 0.5,
    flying: 0.5,
    psychic: 2,
    ghost: 0.5,
    dark: 2,
    steel: 0.5,
    fairy: 0.5,
  },
  rock: { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost: { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon: { dragon: 2, steel: 0.5, fairy: 0 },
  dark: { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel: { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy: { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

export function getTypeEffectiveness(
  attackingType: PokemonTypeName,
  defendingType: PokemonTypeName,
): number {
  return TYPE_EFFECTIVENESS_OVERRIDES[attackingType][defendingType] ?? 1;
}

/**
 * Combined defensive multiplier for a Pokémon with 1 or 2 types against an incoming attack type.
 */
export function getDefensiveMultiplier(
  attackingType: PokemonTypeName,
  defendingTypes: readonly PokemonTypeName[],
): number {
  let multiplier = 1;
  for (const defendingType of defendingTypes) {
    multiplier *= getTypeEffectiveness(attackingType, defendingType);
  }
  return multiplier;
}

/**
 * Returns all types that a Pokémon can hit super-effectively using its STAB types.
 */
export function getStabSuperEffectiveTargets(types: readonly PokemonTypeName[]): PokemonTypeName[] {
  const targets: PokemonTypeName[] = [];
  for (const defender of POKEMON_TYPES) {
    const hitsSuperEffective = types.some(
      (attacker) => getTypeEffectiveness(attacker, defender) > 1,
    );
    if (hitsSuperEffective) {
      targets.push(defender);
    }
  }
  return targets;
}

/**
 * Classifies a Pokémon as physical, special, or mixed attacker based on base Attack vs Sp. Atk.
 */
export function getAttackerProfile(pokemon: Pick<PokemonSummary, "stats">): AttackerProfile {
  const diff = pokemon.stats.attack - pokemon.stats.specialAttack;
  if (diff >= 15) {
    return "physical";
  }
  if (diff <= -15) {
    return "special";
  }
  return "mixed";
}

/**
 * Computes real-time defensive weakness/resistance matrix, uncovered weaknesses,
 * STAB offensive coverage, average BST, and physical/special balance for a team.
 */
export function analyzeTeam(members: readonly PokemonSummary[]): TeamAnalysis {
  const defensiveMatrix: TypeDefenseSummary[] = [];
  const uncoveredWeaknesses: PokemonTypeName[] = [];

  for (const attackingType of POKEMON_TYPES) {
    let weakCount = 0;
    let resistCount = 0;
    let immuneCount = 0;

    for (const member of members) {
      const multiplier = getDefensiveMultiplier(attackingType, member.types);
      if (multiplier === 0) {
        immuneCount += 1;
      } else if (multiplier < 1) {
        resistCount += 1;
      } else if (multiplier > 1) {
        weakCount += 1;
      }
    }

    // Immunity counts strongly toward defensive coverage
    const netScore = resistCount + immuneCount * 1.5 - weakCount;
    defensiveMatrix.push({
      type: attackingType,
      weakCount,
      resistCount,
      immuneCount,
      netScore,
    });

    if (weakCount > 0 && resistCount + immuneCount === 0) {
      uncoveredWeaknesses.push(attackingType);
    } else if (weakCount >= 3 && netScore < 0) {
      uncoveredWeaknesses.push(attackingType);
    }
  }

  const offensiveCoverageSet = new Set<PokemonTypeName>();
  let totalBst = 0;
  let physicalCount = 0;
  let specialCount = 0;
  let mixedCount = 0;

  for (const member of members) {
    totalBst += member.bst;
    const profile = getAttackerProfile(member);
    if (profile === "physical") {
      physicalCount += 1;
    } else if (profile === "special") {
      specialCount += 1;
    } else {
      mixedCount += 1;
    }

    for (const target of getStabSuperEffectiveTargets(member.types)) {
      offensiveCoverageSet.add(target);
    }
  }

  return {
    defensiveMatrix,
    uncoveredWeaknesses,
    offensiveCoverage: POKEMON_TYPES.filter((type) => offensiveCoverageSet.has(type)),
    averageBst: members.length > 0 ? Math.round(totalBst / members.length) : 0,
    physicalCount,
    specialCount,
    mixedCount,
  };
}
