import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isStarterFinalPokemon } from "@/lib/generations";
import { isFinalEvolutionInGeneration, isSpecialSpecies } from "@/lib/pokedex-evolution-index";
import { buildStrategicTeam, resolveFixedStarter } from "@/lib/team-builder-algorithm";
import {
  analyzeTeam,
  getAttackerProfile,
  getDefensiveMultiplier,
  getTypeEffectiveness,
} from "@/lib/type-chart";
import type { GenerationId, PokemonSummary, PokemonTypeName } from "@/types/pokemon";
import type { TeamBuilderOptions } from "@/types/team-builder";

function makePokemon(params: {
  id: number;
  slug: string;
  types: PokemonTypeName[];
  attack: number;
  specialAttack: number;
  bst?: number;
  gen?: GenerationId;
}): PokemonSummary {
  const remaining = Math.max(200, (params.bst ?? 530) - params.attack - params.specialAttack);
  const perStat = Math.floor(remaining / 4);
  const stats = {
    hp: perStat,
    attack: params.attack,
    defense: perStat,
    specialAttack: params.specialAttack,
    specialDefense: perStat,
    speed: remaining - perStat * 3,
  };
  const bst =
    stats.hp +
    stats.attack +
    stats.defense +
    stats.specialAttack +
    stats.specialDefense +
    stats.speed;

  return {
    id: params.id,
    nationalDexNumber: params.id,
    slug: params.slug,
    speciesSlug: params.slug,
    displayName: params.slug,
    regionalForm: null,
    introducedGeneration: params.gen ?? 1,
    types: params.types,
    stats,
    bst,
    spriteUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${params.id}.png`,
    fallbackSpriteUrl: null,
  };
}

const SAMPLE_POOL: PokemonSummary[] = [
  makePokemon({
    id: 3,
    slug: "venusaur",
    types: ["grass", "poison"],
    attack: 82,
    specialAttack: 100,
    bst: 525,
  }),
  makePokemon({
    id: 6,
    slug: "charizard",
    types: ["fire", "flying"],
    attack: 84,
    specialAttack: 109,
    bst: 534,
  }),
  makePokemon({
    id: 9,
    slug: "blastoise",
    types: ["water"],
    attack: 83,
    specialAttack: 85,
    bst: 530,
  }),
  makePokemon({
    id: 59,
    slug: "arcanine",
    types: ["fire"],
    attack: 110,
    specialAttack: 100,
    bst: 555,
  }),
  makePokemon({
    id: 136,
    slug: "flareon",
    types: ["fire"],
    attack: 130,
    specialAttack: 95,
    bst: 525,
  }),
  makePokemon({
    id: 126,
    slug: "magmar",
    types: ["fire"],
    attack: 95,
    specialAttack: 100,
    bst: 495,
  }),
  makePokemon({
    id: 130,
    slug: "gyarados",
    types: ["water", "flying"],
    attack: 125,
    specialAttack: 60,
    bst: 540,
  }),
  makePokemon({
    id: 121,
    slug: "starmie",
    types: ["water", "psychic"],
    attack: 75,
    specialAttack: 100,
    bst: 520,
  }),
  makePokemon({
    id: 131,
    slug: "lapras",
    types: ["water", "ice"],
    attack: 85,
    specialAttack: 85,
    bst: 535,
  }),
  makePokemon({
    id: 103,
    slug: "exeggutor",
    types: ["grass", "psychic"],
    attack: 95,
    specialAttack: 125,
    bst: 530,
  }),
  makePokemon({
    id: 45,
    slug: "vileplume",
    types: ["grass", "poison"],
    attack: 80,
    specialAttack: 110,
    bst: 490,
  }),
  makePokemon({
    id: 71,
    slug: "victreebel",
    types: ["grass", "poison"],
    attack: 105,
    specialAttack: 100,
    bst: 490,
  }),
  makePokemon({
    id: 149,
    slug: "dragonite",
    types: ["dragon", "flying"],
    attack: 134,
    specialAttack: 100,
    bst: 600,
  }),
  makePokemon({
    id: 143,
    slug: "snorlax",
    types: ["normal"],
    attack: 110,
    specialAttack: 65,
    bst: 540,
  }),
  makePokemon({
    id: 94,
    slug: "gengar",
    types: ["ghost", "poison"],
    attack: 65,
    specialAttack: 130,
    bst: 500,
  }),
  makePokemon({
    id: 65,
    slug: "alakazam",
    types: ["psychic"],
    attack: 50,
    specialAttack: 135,
    bst: 500,
  }),
  makePokemon({
    id: 112,
    slug: "rhydon",
    types: ["ground", "rock"],
    attack: 130,
    specialAttack: 45,
    bst: 485,
  }),
  makePokemon({
    id: 82,
    slug: "magneton",
    types: ["electric", "steel"],
    attack: 60,
    specialAttack: 120,
    bst: 465,
  }),
  makePokemon({
    id: 135,
    slug: "jolteon",
    types: ["electric"],
    attack: 65,
    specialAttack: 110,
    bst: 525,
  }),
  makePokemon({
    id: 68,
    slug: "machamp",
    types: ["fighting"],
    attack: 130,
    specialAttack: 65,
    bst: 505,
  }),
  makePokemon({
    id: 34,
    slug: "nidoking",
    types: ["poison", "ground"],
    attack: 102,
    specialAttack: 85,
    bst: 505,
  }),
  makePokemon({
    id: 36,
    slug: "clefable",
    types: ["fairy"],
    attack: 70,
    specialAttack: 95,
    bst: 483,
  }),
];

describe("type-chart", () => {
  it("computes immunities, resistances, and 4x weaknesses accurately", () => {
    assert.equal(getTypeEffectiveness("ground", "flying"), 0);
    assert.equal(getTypeEffectiveness("dragon", "fairy"), 0);
    assert.equal(getTypeEffectiveness("ghost", "normal"), 0);
    assert.equal(getDefensiveMultiplier("ice", ["dragon", "flying"]), 4);
    assert.equal(getDefensiveMultiplier("ground", ["fire", "flying"]), 0);
    assert.equal(getDefensiveMultiplier("water", ["water", "grass"]), 0.25);
  });

  it("classifies physical, special, and mixed attackers", () => {
    assert.equal(getAttackerProfile(SAMPLE_POOL[12]), "physical"); // Dragonite 134 vs 100
    assert.equal(getAttackerProfile(SAMPLE_POOL[14]), "special"); // Gengar 65 vs 130
    assert.equal(getAttackerProfile(SAMPLE_POOL[2]), "mixed"); // Blastoise 83 vs 85
  });

  it("analyzes team weaknesses, offensive coverage, and average BST", () => {
    const squad = [SAMPLE_POOL[0], SAMPLE_POOL[1], SAMPLE_POOL[2]];
    const analysis = analyzeTeam(squad);
    assert.equal(analysis.averageBst, Math.round((525 + 534 + 530) / 3));
    assert.ok(analysis.offensiveCoverage.includes("water"));
    assert.ok(analysis.offensiveCoverage.includes("fire"));
    assert.ok(analysis.offensiveCoverage.includes("grass"));
  });
});

describe("pokedex-evolution-index", () => {
  it("handles generation-aware evolutions and regional form exceptions", () => {
    // Electabuzz (#125) evolves into Electivire in Gen 4
    assert.equal(
      isFinalEvolutionInGeneration(
        { nationalDexNumber: 125, slug: "electabuzz", regionalForm: null },
        3,
      ),
      true,
    );
    assert.equal(
      isFinalEvolutionInGeneration(
        { nationalDexNumber: 125, slug: "electabuzz", regionalForm: null },
        4,
      ),
      false,
    );

    // Kanto Farfetch'd (#83) never evolves; Galarian Farfetch'd evolves into Sirfetch'd
    assert.equal(
      isFinalEvolutionInGeneration(
        { nationalDexNumber: 83, slug: "farfetchd", regionalForm: null },
        9,
      ),
      true,
    );
    assert.equal(
      isFinalEvolutionInGeneration(
        { nationalDexNumber: 83, slug: "farfetchd-galar", regionalForm: "galar" },
        9,
      ),
      false,
    );
  });

  it("flags Legendary, Mythical, and Paradox species accurately", () => {
    assert.equal(isSpecialSpecies(150), true); // Mewtwo (Legendary)
    assert.equal(isSpecialSpecies(151), true); // Mew (Mythical)
    assert.equal(isSpecialSpecies(987), true); // Flutter Mane (Paradox)
    assert.equal(isSpecialSpecies(6), false); // Charizard
  });
});

describe("buildStrategicTeam", () => {
  const defaultOptions: TeamBuilderOptions = {
    mode: "optimized",
    generation: 1,
    onlyNewInGeneration: false,
    includeSpecial: false,
    limitOneStarter: true,
    fixedStarterSlug: null,
  };

  it("generates 6 slots (Water, Fire, Grass + 3 Coverage) with 3 unique recommendations per slot", () => {
    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: defaultOptions,
    });

    assert.equal(result.slots.length, 6);
    assert.deepEqual(
      result.slots.map((s) => s.role),
      ["water", "fire", "grass", "coverage", "coverage", "coverage"],
    );

    const primarySpecies = new Set<number>();
    for (const slot of result.slots) {
      assert.equal(slot.recommendations.length, 3);
      const primary = slot.recommendations[slot.selectedIndex];
      assert.ok(primary);
      assert.equal(primarySpecies.has(primary.nationalDexNumber), false);
      primarySpecies.add(primary.nationalDexNumber);

      if (slot.role !== "coverage" && slot.role !== "random") {
        assert.ok(primary.types.includes(slot.role));
      }
    }

    assert.ok(result.analysis.averageBst >= 500);
    assert.ok(result.analysis.offensiveCoverage.length >= 10);
  });

  it("pins the chosen starter's final evolution in its matching core slot", () => {
    assert.deepEqual(resolveFixedStarter(1, "charmander"), {
      finalSlug: "charizard",
      role: "fire",
      slotIndex: 1,
    });

    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: { ...defaultOptions, fixedStarterSlug: "charmander" },
    });

    assert.equal(result.slots[1].recommendations[0].slug, "charizard");
    assert.equal(result.slots[1].selectedIndex, 0);
  });

  it("preserves locked slots and avoids duplicating locked species in unlocked slots", () => {
    const lockedGengar = SAMPLE_POOL.find((p) => p.slug === "gengar")!;
    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: defaultOptions,
      lockedSlots: [
        {
          slotIndex: 3,
          pokemon: lockedGengar,
          recommendations: [lockedGengar],
          selectedIndex: 0,
        },
      ],
    });

    assert.equal(result.slots[3].locked, true);
    assert.equal(result.slots[3].recommendations[0].slug, "gengar");

    for (const slot of result.slots) {
      if (slot.slotIndex === 3) {
        continue;
      }
      assert.notEqual(slot.recommendations[0].slug, "gengar");
    }
  });

  it("generates a truly random 6-Pokémon team with 3 unique options per slot, respecting locks and starter", () => {
    function createSeededRng(seed: number): () => number {
      let state = seed >>> 0;
      return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
      };
    }

    const lockedAlakazam = SAMPLE_POOL.find((p) => p.slug === "alakazam")!;
    const drawA = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: { ...defaultOptions, mode: "random", fixedStarterSlug: "squirtle" },
      lockedSlots: [
        {
          slotIndex: 2,
          pokemon: lockedAlakazam,
          recommendations: [lockedAlakazam],
          selectedIndex: 0,
        },
      ],
      rng: createSeededRng(42),
    });

    const drawB = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: { ...defaultOptions, mode: "random" },
      rng: createSeededRng(999),
    });

    assert.equal(drawA.slots.length, 6);
    assert.equal(drawA.slots[0].recommendations[0].slug, "blastoise");
    assert.equal(drawA.slots[2].locked, true);
    assert.equal(drawA.slots[2].recommendations[0].slug, "alakazam");

    const primarySpeciesA = new Set<number>();
    for (const slot of drawA.slots) {
      const primary = slot.recommendations[slot.selectedIndex];
      assert.ok(primary);
      assert.equal(primarySpeciesA.has(primary.nationalDexNumber), false);
      primarySpeciesA.add(primary.nationalDexNumber);
      if (!slot.locked) {
        assert.equal(slot.recommendations.length, 3);
      }
    }

    // All slots in pure random draw (without starter) have role "random" and differ across seeds
    assert.ok(drawB.slots.every((slot) => slot.role === "random"));
    const slugsA = drawA.slots.map((s) => s.recommendations[s.selectedIndex].slug).join(",");
    const slugsB = drawB.slots.map((s) => s.recommendations[s.selectedIndex].slug).join(",");
    assert.notEqual(slugsA, slugsB);
  });

  it("enforces at most 1 starter per team in both optimized and random modes when limitOneStarter is enabled", () => {
    // Optimized mode with Charizard fixed -> no other slot (primary or alternative) may contain a starter
    const optimized = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: {
        ...defaultOptions,
        mode: "optimized",
        limitOneStarter: true,
        fixedStarterSlug: "charmander",
      },
    });

    const optimizedStarters = optimized.slots
      .map((s) => s.recommendations[s.selectedIndex])
      .filter((p) => isStarterFinalPokemon(p));
    assert.equal(optimizedStarters.length, 1);
    assert.equal(optimizedStarters[0].slug, "charizard");

    // Non-starter slots should also exclude starters from their clickable alternatives
    for (const slot of optimized.slots) {
      if (slot.slotIndex === 1) {
        continue;
      }
      assert.equal(
        slot.recommendations.some((rec) => isStarterFinalPokemon(rec)),
        false,
      );
    }

    // Random mode with limitOneStarter: true across multiple draws never exceeds 1 starter
    function createSeededRng(seed: number): () => number {
      let state = seed >>> 0;
      return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
      };
    }

    for (const seed of [1, 7, 42, 123, 999]) {
      const randomDraw = buildStrategicTeam({
        candidates: SAMPLE_POOL,
        options: {
          ...defaultOptions,
          mode: "random",
          limitOneStarter: true,
        },
        rng: createSeededRng(seed),
      });

      const primaryStarters = randomDraw.slots
        .map((s) => s.recommendations[s.selectedIndex])
        .filter((p) => isStarterFinalPokemon(p));
      assert.ok(primaryStarters.length <= 1);
    }
  });
});
