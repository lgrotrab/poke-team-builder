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

// Cria um Pokémon fictício simples para testar as regras sem depender de internet
function makePokemon({ id, slug, types, attack, specialAttack, bst = 530, gen = 1 }) {
  const remaining = Math.max(200, bst - attack - specialAttack);
  const perStat = Math.floor(remaining / 4);
  const stats = {
    hp: perStat,
    attack,
    defense: perStat,
    specialAttack,
    specialDefense: perStat,
    speed: remaining - perStat * 3,
  };
  const totalBst =
    stats.hp +
    stats.attack +
    stats.defense +
    stats.specialAttack +
    stats.specialDefense +
    stats.speed;

  return {
    id,
    nationalDexNumber: id,
    slug,
    speciesSlug: slug,
    displayName: slug,
    regionalForm: null,
    introducedGeneration: gen,
    types,
    stats,
    bst: totalBst,
    spriteUrl: `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`,
    fallbackSpriteUrl: null,
  };
}

// Conjunto enxuto de Pokémon variados usados nos testes do algoritmo
const SAMPLE_POOL = [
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

// Gerador previsível de números aleatórios para que os testes sempre tenham o mesmo resultado
function createSeededRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe("tabela de tipos e análise do time", () => {
  it("calcula imunidades, resistências duplas e fraquezas 4x corretamente", () => {
    assert.equal(getTypeEffectiveness("ground", "flying"), 0);
    assert.equal(getTypeEffectiveness("dragon", "fairy"), 0);
    assert.equal(getTypeEffectiveness("ghost", "normal"), 0);
    assert.equal(getDefensiveMultiplier("ice", ["dragon", "flying"]), 4);
    assert.equal(getDefensiveMultiplier("ground", ["fire", "flying"]), 0);
    assert.equal(getDefensiveMultiplier("water", ["water", "grass"]), 0.25);
  });

  it("identifica atacantes físicos, especiais e mistos", () => {
    assert.equal(getAttackerProfile(SAMPLE_POOL[12]), "physical");
    assert.equal(getAttackerProfile(SAMPLE_POOL[14]), "special");
    assert.equal(getAttackerProfile(SAMPLE_POOL[2]), "mixed");
  });

  it("calcula média de status e cobertura ofensiva do time", () => {
    const squad = [SAMPLE_POOL[0], SAMPLE_POOL[1], SAMPLE_POOL[2]];
    const analysis = analyzeTeam(squad);
    assert.equal(analysis.averageBst, Math.round((525 + 534 + 530) / 3));
    assert.ok(analysis.offensiveCoverage.includes("water"));
    assert.ok(analysis.offensiveCoverage.includes("fire"));
    assert.ok(analysis.offensiveCoverage.includes("grass"));
  });
});

describe("regras de evolução e espécies especiais por geração", () => {
  it("respeita evoluções adicionadas em gerações futuras e formas regionais", () => {
    // Electabuzz era forma final até a Gen 3, mas passou a evoluir na Gen 4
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

    // Farfetch'd de Kanto não evolui; já o de Galar evolui para Sirfetch'd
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

  it("reconhece corretamente Lendários, Míticos e Paradox", () => {
    assert.equal(isSpecialSpecies(150), true); // Mewtwo
    assert.equal(isSpecialSpecies(151), true); // Mew
    assert.equal(isSpecialSpecies(987), true); // Flutter Mane
    assert.equal(isSpecialSpecies(6), false); // Charizard
  });
});

describe("algoritmo do Team Builder", () => {
  const defaultOptions = {
    mode: "optimized",
    generation: 1,
    onlyNewInGeneration: false,
    includeSpecial: false,
    limitOneStarter: true,
    fixedStarterSlug: null,
  };

  it("gera 6 slots (Water, Fire, Grass + 3 Cobertura) com 3 opções únicas por slot", () => {
    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: defaultOptions,
    });

    assert.equal(result.slots.length, 6);
    assert.deepEqual(
      result.slots.map((s) => s.role),
      ["water", "fire", "grass", "coverage", "coverage", "coverage"],
    );

    const primarySpecies = new Set();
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

  it("fixa a evolução final do inicial escolhido no slot certo", () => {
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

  it("mantém slots travados intactos e não repete a espécie nos demais slots", () => {
    const lockedGengar = SAMPLE_POOL.find((p) => p.slug === "gengar");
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

  it("sorteia 6 Pokémon aleatórios respeitando travas, inicial fixo e 3 opções por slot", () => {
    const lockedAlakazam = SAMPLE_POOL.find((p) => p.slug === "alakazam");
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

    const primarySpeciesA = new Set();
    for (const slot of drawA.slots) {
      const primary = slot.recommendations[slot.selectedIndex];
      assert.ok(primary);
      assert.equal(primarySpeciesA.has(primary.nationalDexNumber), false);
      primarySpeciesA.add(primary.nationalDexNumber);
      if (!slot.locked) {
        assert.equal(slot.recommendations.length, 3);
      }
    }

    assert.ok(drawB.slots.every((slot) => slot.role === "random"));
    const slugsA = drawA.slots.map((s) => s.recommendations[s.selectedIndex].slug).join(",");
    const slugsB = drawB.slots.map((s) => s.recommendations[s.selectedIndex].slug).join(",");
    assert.notEqual(slugsA, slugsB);
  });

  it("limita a no máximo 1 inicial por time tanto no modo otimizado quanto no aleatório", () => {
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

    // Os outros 5 slots também não devem sugerir iniciais nas opções extras
    for (const slot of optimized.slots) {
      if (slot.slotIndex === 1) {
        continue;
      }
      assert.equal(
        slot.recommendations.some((rec) => isStarterFinalPokemon(rec)),
        false,
      );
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
