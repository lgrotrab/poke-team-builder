// Lista fixa com os 18 tipos oficiais de Pokémon (mantidos em inglês como na PokéAPI)
export const POKEMON_TYPES = [
  "normal",
  "fire",
  "water",
  "electric",
  "grass",
  "ice",
  "fighting",
  "poison",
  "ground",
  "flying",
  "psychic",
  "bug",
  "rock",
  "ghost",
  "dragon",
  "dark",
  "steel",
  "fairy",
];

// Tabela de multiplicadores de dano: tipo atacante -> { tipo defensor: multiplicador }.
// Quando um par não aparece na tabela, significa dano normal (1x).
const TYPE_EFFECTIVENESS_OVERRIDES = {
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

// Nas Gerações 1 a 3, todos os golpes de dano de cada tipo tinham categoria fixa
export const PRE_GEN4_PHYSICAL_TYPES = new Set([
  "normal",
  "fighting",
  "flying",
  "poison",
  "ground",
  "rock",
  "bug",
  "ghost",
  "steel",
]);

export const PRE_GEN4_SPECIAL_TYPES = new Set([
  "fire",
  "water",
  "grass",
  "electric",
  "psychic",
  "ice",
  "dragon",
  "dark",
]);

// Define se um golpe era Physical, Special ou Status em uma geração específica:
// - Golpes de Status sempre continuam Status.
// - Nas Gerações 1 a 3, a categoria dependia exclusivamente do tipo do golpe.
// - A partir da Geração 4, cada golpe passou a ter sua categoria própria.
export function resolveMoveCategoryForGeneration(moveType, modernDamageClass, generation) {
  if (!modernDamageClass) {
    return null;
  }
  if (modernDamageClass === "status") {
    return "status";
  }
  if (generation <= 3 && moveType) {
    if (PRE_GEN4_PHYSICAL_TYPES.has(moveType)) {
      return "physical";
    }
    if (PRE_GEN4_SPECIAL_TYPES.has(moveType)) {
      return "special";
    }
  }
  return modernDamageClass;
}

// Retorna o multiplicador de dano entre um tipo atacante e um tipo defensor
export function getTypeEffectiveness(attackingType, defendingType) {
  return TYPE_EFFECTIVENESS_OVERRIDES[attackingType][defendingType] ?? 1;
}

// Calcula o dano final que um Pokémon (de 1 ou 2 tipos) recebe de um tipo atacante
export function getDefensiveMultiplier(attackingType, defendingTypes) {
  let multiplier = 1;
  for (const defendingType of defendingTypes) {
    multiplier *= getTypeEffectiveness(attackingType, defendingType);
  }
  return multiplier;
}

// Lista todos os tipos que o Pokémon consegue acertar com dano dobrado usando seus próprios tipos
export function getStabSuperEffectiveTargets(types) {
  const targets = [];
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

// Classifica o Pokémon como atacante físico, especial ou misto comparando Attack e Sp. Atk
export function getAttackerProfile(pokemon) {
  const diff = pokemon.stats.attack - pokemon.stats.specialAttack;
  if (diff >= 15) {
    return "physical";
  }
  if (diff <= -15) {
    return "special";
  }
  return "mixed";
}

// Faz a análise completa do time em tempo real: fraquezas, resistências, cobertura de ataque,
// média de status (BST) e equilíbrio entre atacantes físicos e especiais.
export function analyzeTeam(members) {
  const defensiveMatrix = [];
  const uncoveredWeaknesses = [];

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

    // Imunidade vale um peso extra na defesa porque anula completamente o ataque
    const netScore = resistCount + immuneCount * 1.5 - weakCount;
    defensiveMatrix.push({
      type: attackingType,
      weakCount,
      resistCount,
      immuneCount,
      netScore,
    });

    // Marca como fraqueza descoberta se ninguém resiste ou se há 3+ membros fracos sem compensação
    if (weakCount > 0 && resistCount + immuneCount === 0) {
      uncoveredWeaknesses.push(attackingType);
    } else if (weakCount >= 3 && netScore < 0) {
      uncoveredWeaknesses.push(attackingType);
    }
  }

  const offensiveCoverageSet = new Set();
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
