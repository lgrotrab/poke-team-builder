import { describe, expect, it } from "vitest";
import {
  GENERATIONS,
  getGenerationForDexId,
  getGenerationForVersionGroup,
  isParadoxSpecies,
  isStarterFinalPokemon,
  parseGenerationSlug,
} from "@/lib/generations";
import { isFinalEvolutionInGeneration, isSpecialSpecies } from "@/lib/pokedex-evolution-index";
import {
  POKEMON_TYPES,
  analyzeTeam,
  getAttackerProfile,
  getDefensiveMultiplier,
  getStabSuperEffectiveTargets,
  getTypeEffectiveness,
  resolveMoveCategoryForGeneration,
} from "@/lib/type-chart";

function makeMember({ types, attack = 80, specialAttack = 80, bst = 500 }) {
  return {
    types,
    bst,
    stats: {
      hp: 80,
      attack,
      defense: 80,
      specialAttack,
      specialDefense: 80,
      speed: 100,
    },
  };
}

describe("tabela de tipos e análise estratégica (lib/type-chart)", () => {
  it("mantém os 18 tipos oficiais e calcula multiplicadores simples e combinados", () => {
    expect(POKEMON_TYPES).toHaveLength(18);
    expect(getTypeEffectiveness("fire", "grass")).toBe(2);
    expect(getTypeEffectiveness("fire", "water")).toBe(0.5);
    expect(getTypeEffectiveness("normal", "ghost")).toBe(0);
    expect(getTypeEffectiveness("normal", "fire")).toBe(1);

    // Tipo duplo: Rock em Fire/Flying dá 4x; Grass em Fire/Flying dá 0.25x
    expect(getDefensiveMultiplier("rock", ["fire", "flying"])).toBe(4);
    expect(getDefensiveMultiplier("grass", ["fire", "flying"])).toBe(0.25);
    // Imunidade (0x) anula completamente qualquer fraqueza do outro tipo
    expect(getDefensiveMultiplier("ground", ["electric", "flying"])).toBe(0);
    expect(getDefensiveMultiplier("dragon", ["dragon", "fairy"])).toBe(0);
  });

  it("resolve a categoria de golpes corretamente entre Gerações 1-3 e Geração 4+", () => {
    expect(resolveMoveCategoryForGeneration("fire", null, 1)).toBeNull();
    expect(resolveMoveCategoryForGeneration("fire", "status", 1)).toBe("status");

    // Nas Gerações 1 a 3 a categoria era fixa pelo tipo (Fire = Special, Ghost = Physical)
    expect(resolveMoveCategoryForGeneration("fire", "physical", 3)).toBe("special");
    expect(resolveMoveCategoryForGeneration("ghost", "special", 2)).toBe("physical");

    // A partir da Geração 4 respeita a categoria moderna individual do golpe
    expect(resolveMoveCategoryForGeneration("fire", "physical", 4)).toBe("physical");
    expect(resolveMoveCategoryForGeneration("ghost", "special", 4)).toBe("special");
  });

  it("calcula alvos super efetivos de STAB e classifica perfil físico, especial ou misto", () => {
    expect(getStabSuperEffectiveTargets(["ground"])).toEqual([
      "fire",
      "electric",
      "poison",
      "rock",
      "steel",
    ]);

    expect(
      getAttackerProfile(makeMember({ types: ["normal"], attack: 95, specialAttack: 80 })),
    ).toBe("physical");
    expect(
      getAttackerProfile(makeMember({ types: ["normal"], attack: 80, specialAttack: 95 })),
    ).toBe("special");
    expect(
      getAttackerProfile(makeMember({ types: ["normal"], attack: 94, specialAttack: 80 })),
    ).toBe("mixed");
  });

  it("analisa fraquezas descobertas, imunidades, cobertura STAB e média de BST", () => {
    const emptyAnalysis = analyzeTeam([]);
    expect(emptyAnalysis.averageBst).toBe(0);
    expect(emptyAnalysis.uncoveredWeaknesses).toEqual([]);
    expect(emptyAnalysis.offensiveCoverage).toEqual([]);

    // 3 Pokémon fracos a Electric sem nenhuma resistência ou imunidade
    const weakTeam = [
      makeMember({ types: ["water"], attack: 110, specialAttack: 70, bst: 530 }),
      makeMember({ types: ["water", "flying"], attack: 70, specialAttack: 110, bst: 540 }),
      makeMember({ types: ["flying"], attack: 90, specialAttack: 90, bst: 490 }),
    ];

    const weakAnalysis = analyzeTeam(weakTeam);
    expect(weakAnalysis.uncoveredWeaknesses).toContain("electric");
    expect(weakAnalysis.averageBst).toBe(520);
    expect(weakAnalysis.physicalCount).toBe(1);
    expect(weakAnalysis.specialCount).toBe(1);
    expect(weakAnalysis.mixedCount).toBe(1);
    expect(weakAnalysis.offensiveCoverage).toEqual(
      expect.arrayContaining(["fire", "ground", "rock", "grass", "fighting", "bug"]),
    );

    // Imunidade tem peso 1.5 no netScore e cobre fraqueza isolada
    const balancedTeam = [
      makeMember({ types: ["water"], bst: 500 }),
      makeMember({ types: ["ground"], bst: 500 }),
    ];
    const balancedAnalysis = analyzeTeam(balancedTeam);
    const electricRow = balancedAnalysis.defensiveMatrix.find((row) => row.type === "electric");
    expect(electricRow).toEqual({
      type: "electric",
      weakCount: 1,
      resistCount: 0,
      immuneCount: 1,
      netScore: 0.5,
    });
    expect(balancedAnalysis.uncoveredWeaknesses).not.toContain("electric");
  });
});

describe("regras de gerações e índice de evoluções (lib/generations + lib/pokedex-evolution-index)", () => {
  it("mapeia faixas da Pokédex Nacional, slugs de geração e grupos de jogos", () => {
    expect(GENERATIONS).toHaveLength(9);
    expect(getGenerationForDexId(1)).toBe(1);
    expect(getGenerationForDexId(151)).toBe(1);
    expect(getGenerationForDexId(152)).toBe(2);
    expect(getGenerationForDexId(1025)).toBe(9);
    expect(getGenerationForDexId(9999)).toBe(9);

    expect(parseGenerationSlug("generation-iv")).toBe(4);
    expect(parseGenerationSlug("generation-desconhecida")).toBeNull();
    expect(getGenerationForVersionGroup("scarlet-violet")).toBe(9);
    expect(getGenerationForVersionGroup("desconhecido")).toBeNull();
  });

  it("identifica evoluções finais de iniciais (inclusive formas regionais) e espécies especiais", () => {
    expect(isStarterFinalPokemon({ slug: "charizard", speciesSlug: "charizard" })).toBe(true);
    expect(isStarterFinalPokemon({ slug: "typhlosion-hisui", speciesSlug: "typhlosion" })).toBe(
      true,
    );
    expect(isStarterFinalPokemon({ slug: "charmander", speciesSlug: "charmander" })).toBe(false);

    expect(isParadoxSpecies(984)).toBe(true);
    expect(isParadoxSpecies(25)).toBe(false);

    // Lendário (Mewtwo 150), Mítico (Mew 151), Paradox (Great Tusk 984) e comum (Pikachu 25)
    expect(isSpecialSpecies(150)).toBe(true);
    expect(isSpecialSpecies(151)).toBe(true);
    expect(isSpecialSpecies(984)).toBe(true);
    expect(isSpecialSpecies(25)).toBe(false);
  });

  it("determina corretamente se um Pokémon é evolução final em cada geração", () => {
    // Golbat (#42) ganhou evolução (Crobat) na Geração 2
    const golbat = { nationalDexNumber: 42, slug: "golbat", regionalForm: null };
    expect(isFinalEvolutionInGeneration(golbat, 1)).toBe(true);
    expect(isFinalEvolutionInGeneration(golbat, 2)).toBe(false);

    // Primeape (#57) só ganhou evolução (Annihilape) na Geração 9
    const primeape = { nationalDexNumber: 57, slug: "primeape", regionalForm: null };
    expect(isFinalEvolutionInGeneration(primeape, 8)).toBe(true);
    expect(isFinalEvolutionInGeneration(primeape, 9)).toBe(false);

    // Farfetch'd normal não evolui, mas a forma de Galar evolui para Sirfetch'd
    const farfetchdNormal = { nationalDexNumber: 83, slug: "farfetchd", regionalForm: null };
    const farfetchdGalar = {
      nationalDexNumber: 83,
      slug: "farfetchd-galar",
      regionalForm: "galar",
    };
    expect(isFinalEvolutionInGeneration(farfetchdNormal, 8)).toBe(true);
    expect(isFinalEvolutionInGeneration(farfetchdGalar, 8)).toBe(false);

    // Charizard (#6) é evolução final em qualquer geração
    const charizard = { nationalDexNumber: 6, slug: "charizard", regionalForm: null };
    expect(isFinalEvolutionInGeneration(charizard, 1)).toBe(true);
    expect(isFinalEvolutionInGeneration(charizard, 9)).toBe(true);
  });
});
