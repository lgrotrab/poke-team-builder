import { describe, expect, it } from "vitest";
import { isStarterFinalPokemon } from "@/lib/generations";
import {
  RECOMMENDATIONS_PER_SLOT,
  TEAM_SLOT_ROLES,
  buildStrategicTeam,
  resolveFixedStarter,
  scoreCandidateForTeam,
} from "@/lib/team-builder-algorithm";

function makeCandidate({
  id,
  slug,
  speciesSlug = slug,
  types,
  attack = 90,
  specialAttack = 90,
  bst = 520,
}) {
  return {
    id,
    nationalDexNumber: id,
    slug,
    speciesSlug,
    displayName: slug,
    regionalForm: null,
    introducedGeneration: 1,
    types,
    bst,
    stats: {
      hp: 85,
      attack,
      defense: 85,
      specialAttack,
      specialDefense: 85,
      speed: 90,
    },
    spriteUrl: `/sprites/official-artwork/${id}.webp`,
    fallbackSpriteUrl: `/sprites/front-default/${id}.webp`,
  };
}

// Pool sintético enxuto e diversificado para testar regras do algoritmo sem depender do banco de dados
const SAMPLE_POOL = [
  makeCandidate({
    id: 3,
    slug: "venusaur",
    types: ["grass", "poison"],
    attack: 82,
    specialAttack: 100,
    bst: 525,
  }),
  makeCandidate({
    id: 6,
    slug: "charizard",
    types: ["fire", "flying"],
    attack: 84,
    specialAttack: 109,
    bst: 534,
  }),
  makeCandidate({
    id: 9,
    slug: "blastoise",
    types: ["water"],
    attack: 83,
    specialAttack: 85,
    bst: 530,
  }),
  makeCandidate({
    id: 130,
    slug: "gyarados",
    types: ["water", "flying"],
    attack: 125,
    specialAttack: 60,
    bst: 540,
  }),
  makeCandidate({
    id: 131,
    slug: "lapras",
    types: ["water", "ice"],
    attack: 85,
    specialAttack: 85,
    bst: 535,
  }),
  makeCandidate({
    id: 121,
    slug: "starmie",
    types: ["water", "psychic"],
    attack: 75,
    specialAttack: 100,
    bst: 520,
  }),
  makeCandidate({
    id: 59,
    slug: "arcanine",
    types: ["fire"],
    attack: 110,
    specialAttack: 100,
    bst: 555,
  }),
  makeCandidate({
    id: 38,
    slug: "ninetales",
    types: ["fire"],
    attack: 76,
    specialAttack: 81,
    bst: 505,
  }),
  makeCandidate({
    id: 126,
    slug: "magmar",
    types: ["fire"],
    attack: 95,
    specialAttack: 100,
    bst: 495,
  }),
  makeCandidate({
    id: 103,
    slug: "exeggutor",
    types: ["grass", "psychic"],
    attack: 95,
    specialAttack: 125,
    bst: 530,
  }),
  makeCandidate({
    id: 45,
    slug: "vileplume",
    types: ["grass", "poison"],
    attack: 80,
    specialAttack: 110,
    bst: 490,
  }),
  makeCandidate({
    id: 71,
    slug: "victreebel",
    types: ["grass", "poison"],
    attack: 105,
    specialAttack: 100,
    bst: 490,
  }),
  makeCandidate({
    id: 143,
    slug: "snorlax",
    types: ["normal"],
    attack: 110,
    specialAttack: 65,
    bst: 540,
  }),
  makeCandidate({
    id: 94,
    slug: "gengar",
    types: ["ghost", "poison"],
    attack: 65,
    specialAttack: 130,
    bst: 500,
  }),
  makeCandidate({
    id: 149,
    slug: "dragonite",
    types: ["dragon", "flying"],
    attack: 134,
    specialAttack: 100,
    bst: 600,
  }),
  makeCandidate({
    id: 65,
    slug: "alakazam",
    types: ["psychic"],
    attack: 50,
    specialAttack: 135,
    bst: 500,
  }),
  makeCandidate({
    id: 112,
    slug: "rhydon",
    types: ["ground", "rock"],
    attack: 130,
    specialAttack: 45,
    bst: 485,
  }),
  makeCandidate({
    id: 135,
    slug: "jolteon",
    types: ["electric"],
    attack: 65,
    specialAttack: 110,
    bst: 525,
  }),
  makeCandidate({
    id: 68,
    slug: "machamp",
    types: ["fighting"],
    attack: 130,
    specialAttack: 65,
    bst: 505,
  }),
  makeCandidate({
    id: 82,
    slug: "magneton",
    types: ["electric", "steel"],
    attack: 60,
    specialAttack: 120,
    bst: 465,
  }),
];

function createSeededRng(seed = 12345) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

describe("motor estratégico do Team Builder (lib/team-builder-algorithm)", () => {
  it("converte inicial escolhido (forma básica ou final) para evolução final e slot corretos", () => {
    expect(resolveFixedStarter(1, "squirtle")).toEqual({
      finalSlug: "blastoise",
      role: "water",
      slotIndex: 0,
    });
    expect(resolveFixedStarter(1, "  CHARIZARD ")).toEqual({
      finalSlug: "charizard",
      role: "fire",
      slotIndex: 1,
    });
    expect(resolveFixedStarter(1, "bulbasaur")).toEqual({
      finalSlug: "venusaur",
      role: "grass",
      slotIndex: 2,
    });
    expect(resolveFixedStarter(1, "pikachu")).toBeNull();
    expect(resolveFixedStarter(99, "bulbasaur")).toBeNull();
    expect(resolveFixedStarter(1, null)).toBeNull();
  });

  it("pontua melhor quem cobre fraquezas descobertas e equilibra o perfil ofensivo", () => {
    // Time composto apenas por atacantes físicos fracos a Electric
    const teamWeakToElectric = [
      makeCandidate({
        id: 130,
        slug: "gyarados",
        types: ["water", "flying"],
        attack: 125,
        specialAttack: 60,
        bst: 520,
      }),
      makeCandidate({
        id: 99,
        slug: "kingler",
        types: ["water"],
        attack: 130,
        specialAttack: 50,
        bst: 520,
      }),
    ];

    const groundSpecial = makeCandidate({
      id: 34,
      slug: "nidoking-special",
      types: ["ground", "poison"],
      attack: 70,
      specialAttack: 115,
      bst: 520,
    });
    const anotherWaterPhysical = makeCandidate({
      id: 98,
      slug: "water-physical",
      types: ["water"],
      attack: 120,
      specialAttack: 60,
      bst: 520,
    });

    const groundScore = scoreCandidateForTeam(groundSpecial, teamWeakToElectric, "coverage", 0);
    const waterScore = scoreCandidateForTeam(
      anotherWaterPhysical,
      teamWeakToElectric,
      "coverage",
      0,
    );

    expect(groundScore).toBeGreaterThan(waterScore);

    // Sem variação (seed 0), a pontuação é estritamente reproduzível
    expect(scoreCandidateForTeam(groundSpecial, teamWeakToElectric, "coverage", 0)).toBe(
      groundScore,
    );
  });

  it("monta 6 slots otimizados seguindo o núcleo Água/Fogo/Planta + Cobertura sem repetir espécies", () => {
    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: {
        mode: "optimized",
        generation: 1,
        limitOneStarter: true,
        fixedStarterSlug: null,
      },
      lockedSlots: [],
      variationSeed: 0,
    });

    expect(result.slots).toHaveLength(6);
    expect(result.slots.map((slot) => slot.role)).toEqual(TEAM_SLOT_ROLES);

    const activeMembers = result.slots.map((slot) => slot.recommendations[slot.selectedIndex]);
    expect(activeMembers.every(Boolean)).toBe(true);

    // Os 3 primeiros slots cumprem o trio base
    expect(activeMembers[0].types).toContain("water");
    expect(activeMembers[1].types).toContain("fire");
    expect(activeMembers[2].types).toContain("grass");

    // Nenhuma espécie repetida e no máximo 1 inicial ativo
    expect(new Set(activeMembers.map((member) => member.nationalDexNumber)).size).toBe(6);
    const activeStarters = activeMembers.filter((member) => isStarterFinalPokemon(member));
    expect(activeStarters.length).toBeLessThanOrEqual(1);

    // Cada slot destravado oferece 3 opções clicáveis sem repetir espécie dentro do mesmo slot
    for (const slot of result.slots) {
      expect(slot.recommendations).toHaveLength(RECOMMENDATIONS_PER_SLOT);
      expect(new Set(slot.recommendations.map((rec) => rec.nationalDexNumber)).size).toBe(
        RECOMMENDATIONS_PER_SLOT,
      );
    }

    expect(result.analysis.averageBst).toBeGreaterThan(450);
  });

  it("respeita inicial fixo, slots travados e limite de 1 inicial no modo otimizado", () => {
    const lockedGengar = SAMPLE_POOL.find((item) => item.slug === "gengar");

    const result = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: {
        mode: "optimized",
        generation: 1,
        limitOneStarter: true,
        fixedStarterSlug: "charmander",
      },
      lockedSlots: [
        {
          slotIndex: 4,
          pokemon: lockedGengar,
          recommendations: [lockedGengar],
          selectedIndex: 99, // índice fora do limite deve cair com segurança para 0
          isManual: true,
        },
      ],
      variationSeed: 1,
    });

    // Charmander vira Charizard no slot 1 (fire)
    expect(result.slots[1].recommendations[result.slots[1].selectedIndex].slug).toBe("charizard");

    // Slot 4 permanece travado com Gengar e selectedIndex corrigido para 0
    expect(result.slots[4].locked).toBe(true);
    expect(result.slots[4].isManual).toBe(true);
    expect(result.slots[4].selectedIndex).toBe(0);
    expect(result.slots[4].recommendations[0].slug).toBe("gengar");

    // Com Charizard fixado e limitOneStarter=true, nenhum outro titular pode ser inicial
    const otherActiveStarters = result.slots
      .filter((slot) => slot.slotIndex !== 1)
      .map((slot) => slot.recommendations[slot.selectedIndex])
      .filter((member) => isStarterFinalPokemon(member));
    expect(otherActiveStarters).toHaveLength(0);
  });

  it("gera resultados determinísticos para a mesma variationSeed e trata pool reduzido sem quebrar", () => {
    const first = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: { mode: "optimized", generation: 1, limitOneStarter: true },
      lockedSlots: [],
      variationSeed: 7,
    });
    const second = buildStrategicTeam({
      candidates: SAMPLE_POOL,
      options: { mode: "optimized", generation: 1, limitOneStarter: true },
      lockedSlots: [],
      variationSeed: 7,
    });

    expect(first.slots.map((s) => s.recommendations[0].slug)).toEqual(
      second.slots.map((s) => s.recommendations[0].slug),
    );

    // Caso extremo: apenas 2 candidatos disponíveis no pool
    const tinyResult = buildStrategicTeam({
      candidates: SAMPLE_POOL.slice(0, 2),
      options: { mode: "optimized", generation: 1, limitOneStarter: true },
      lockedSlots: [],
      variationSeed: 0,
    });

    expect(tinyResult.slots).toHaveLength(6);
    const filledSlots = tinyResult.slots.filter((slot) => slot.recommendations.length > 0);
    const emptySlots = tinyResult.slots.filter((slot) => slot.recommendations.length === 0);
    expect(filledSlots).toHaveLength(2);
    expect(emptySlots).toHaveLength(4);
  });

  it("executa o modo aleatório de forma determinística com RNG injetado respeitando travas e limite de inicial", () => {
    const lockedSnorlax = SAMPLE_POOL.find((item) => item.slug === "snorlax");

    const buildWithSeed = () =>
      buildStrategicTeam({
        candidates: SAMPLE_POOL,
        options: {
          mode: "random",
          generation: 1,
          limitOneStarter: true,
          fixedStarterSlug: "squirtle",
        },
        lockedSlots: [
          {
            slotIndex: 0,
            pokemon: lockedSnorlax,
            recommendations: [lockedSnorlax],
            selectedIndex: 0,
            isManual: true,
          },
        ],
        rng: createSeededRng(42),
      });

    const first = buildWithSeed();
    const second = buildWithSeed();

    expect(first.slots.map((s) => s.recommendations[s.selectedIndex].slug)).toEqual(
      second.slots.map((s) => s.recommendations[s.selectedIndex].slug),
    );

    // Slot 0 travado com Snorlax; inicial fixo vai para o primeiro slot livre (slot 1)
    expect(first.slots[0].locked).toBe(true);
    expect(first.slots[0].recommendations[0].slug).toBe("snorlax");
    expect(first.slots[1].recommendations[0].slug).toBe("blastoise");

    const activeMembers = first.slots.map((slot) => slot.recommendations[slot.selectedIndex]);
    expect(new Set(activeMembers.map((member) => member.nationalDexNumber)).size).toBe(6);
    expect(activeMembers.filter((member) => isStarterFinalPokemon(member))).toHaveLength(1);
  });
});
