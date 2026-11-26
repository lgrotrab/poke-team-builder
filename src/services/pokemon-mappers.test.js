import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCatalogEntries,
  buildGenerationGameplayDiffs,
  detectSpecialFormFlags,
  mapRawAbilityDetail,
  mapRawEncounters,
  mapRawMoveDetail,
  mapRawMoves,
} from "@/services/pokemon-mappers";

describe("mapeadores da PokéAPI", () => {
  it("ordena formas regionais logo após a forma original e ignora variantes de batalha", () => {
    const rawList = [
      { name: "vulpix", url: "https://pokeapi.co/api/v2/pokemon/37/" },
      { name: "pikachu", url: "https://pokeapi.co/api/v2/pokemon/25/" },
      { name: "vulpix-alola", url: "https://pokeapi.co/api/v2/pokemon/10103/" },
      { name: "pikachu-alola-cap", url: "https://pokeapi.co/api/v2/pokemon/10099/" },
      { name: "wooper", url: "https://pokeapi.co/api/v2/pokemon/194/" },
      { name: "wooper-paldea", url: "https://pokeapi.co/api/v2/pokemon/10253/" },
    ];

    const catalog = buildCatalogEntries(rawList);
    assert.deepEqual(
      catalog.map((item) => item.slug),
      ["pikachu", "vulpix", "vulpix-alola", "wooper", "wooper-paldea"],
    );
    assert.equal(catalog[2].displayName, "Vulpix (Alola)");
    assert.equal(catalog[2].introducedGeneration, 7);
    assert.equal(catalog[4].introducedGeneration, 9);
  });

  it("detecta apenas selos de Mega Evolução e Gigantamax a partir das variedades", () => {
    const charizardSpecies = {
      varieties: [
        { is_default: true, pokemon: { name: "charizard", url: ".../6/" } },
        { is_default: false, pokemon: { name: "charizard-mega-x", url: ".../10034/" } },
        { is_default: false, pokemon: { name: "charizard-gmax", url: ".../10196/" } },
      ],
    };

    assert.deepEqual(detectSpecialFormFlags(charizardSpecies), {
      hasMegaEvolution: true,
      hasGigantamax: true,
    });
  });

  it("reconstrói diferenças de tipagem e abilities por geração corretamente", () => {
    // Exemplo clássico: Clefairy era Normal até a Gen 5 e virou Fairy a partir da Gen 6
    const rawClefairy = {
      types: [{ slot: 1, type: { name: "fairy" } }],
      past_types: [
        {
          generation: { name: "generation-v" },
          types: [{ slot: 1, type: { name: "normal" } }],
        },
      ],
      abilities: [
        { slot: 1, is_hidden: false, ability: { name: "cute-charm" } },
        { slot: 3, is_hidden: true, ability: { name: "friend-guard" } },
      ],
      past_abilities: [],
    };

    const diffs = buildGenerationGameplayDiffs(rawClefairy, 1, []);
    const gen1 = diffs.find((d) => d.generation === 1);
    const gen4 = diffs.find((d) => d.generation === 4);
    const gen6 = diffs.find((d) => d.generation === 6);

    assert.deepEqual(gen1.types, ["normal"]);
    assert.deepEqual(gen1.abilities, []); // Abilities só surgiram na Gen 3
    assert.deepEqual(gen4.types, ["normal"]);
    assert.deepEqual(
      gen4.abilities.map((a) => a.slug),
      ["cute-charm"], // Hidden Abilities só surgiram na Gen 5
    );
    assert.deepEqual(gen6.types, ["fairy"]);
    assert.deepEqual(
      gen6.abilities.map((a) => a.slug),
      ["cute-charm", "friend-guard"],
    );
  });

  it("agrupa locais de captura e formata nomes das versões", () => {
    const locations = mapRawEncounters([
      {
        location_area: { name: "viridian-forest-area" },
        version_details: [{ version: { name: "red" } }, { version: { name: "blue" } }],
      },
    ]);

    assert.equal(locations.length, 1);
    assert.equal(locations[0].areaName, "Viridian Forest");
    assert.deepEqual(locations[0].versions, ["Red", "Blue"]);
  });

  it("preenche tipo e categoria (físico/especial/status) nos golpes usando o índice", () => {
    const moveIndex = new Map([
      ["flamethrower", { type: "fire", damageClass: "special" }],
      ["flare-blitz", { type: "fire", damageClass: "physical" }],
    ]);

    const mapped = mapRawMoves(
      {
        moves: [
          {
            move: { name: "flamethrower" },
            version_group_details: [
              {
                level_learned_at: 47,
                move_learn_method: { name: "level-up" },
                version_group: { name: "scarlet-violet" },
              },
            ],
          },
          {
            move: { name: "flare-blitz" },
            version_group_details: [
              {
                level_learned_at: 62,
                move_learn_method: { name: "level-up" },
                version_group: { name: "scarlet-violet" },
              },
            ],
          },
        ],
      },
      moveIndex,
    );

    assert.equal(mapped.length, 2);
    assert.equal(mapped[0].type, "fire");
    assert.equal(mapped[0].damageClass, "special");
    assert.equal(mapped[1].type, "fire");
    assert.equal(mapped[1].damageClass, "physical");
  });

  it("aplica a regra física/especial fixa por tipo nas Gerações 1 a 3 e individual na Gen 4+", () => {
    const rawPokemon = {
      types: [{ slot: 1, type: { name: "fire" } }],
      abilities: [{ slot: 1, is_hidden: false, ability: { name: "blaze" } }],
      past_types: [],
      past_abilities: [],
    };

    const allMoves = [
      // Fire Punch: Special nas Gens 1-3 (tipo Fire), Physical na Gen 4+
      {
        name: "Fire Punch",
        slug: "fire-punch",
        type: "fire",
        damageClass: "physical",
        learnMethod: "tutor",
        levelLearnedAt: 0,
        versionGroup: "emerald",
        generation: 3,
      },
      {
        name: "Fire Punch",
        slug: "fire-punch",
        type: "fire",
        damageClass: "physical",
        learnMethod: "tutor",
        levelLearnedAt: 0,
        versionGroup: "platinum",
        generation: 4,
      },
      // Shadow Ball: Physical nas Gens 2-3 (tipo Ghost), Special na Gen 4+
      {
        name: "Shadow Ball",
        slug: "shadow-ball",
        type: "ghost",
        damageClass: "special",
        learnMethod: "machine",
        levelLearnedAt: 0,
        versionGroup: "emerald",
        generation: 3,
      },
      {
        name: "Shadow Ball",
        slug: "shadow-ball",
        type: "ghost",
        damageClass: "special",
        learnMethod: "machine",
        levelLearnedAt: 0,
        versionGroup: "platinum",
        generation: 4,
      },
      // Bite: Normal (Physical) na Gen 1, Dark (Special) na Gen 2-3, Dark (Physical) na Gen 4+
      {
        name: "Bite",
        slug: "bite",
        type: "dark",
        damageClass: "physical",
        learnMethod: "level-up",
        levelLearnedAt: 10,
        versionGroup: "red-blue",
        generation: 1,
      },
      {
        name: "Bite",
        slug: "bite",
        type: "dark",
        damageClass: "physical",
        learnMethod: "level-up",
        levelLearnedAt: 10,
        versionGroup: "gold-silver",
        generation: 2,
      },
      {
        name: "Bite",
        slug: "bite",
        type: "dark",
        damageClass: "physical",
        learnMethod: "level-up",
        levelLearnedAt: 10,
        versionGroup: "diamond-pearl",
        generation: 4,
      },
      // Swords Dance: sempre Status em qualquer geração
      {
        name: "Swords Dance",
        slug: "swords-dance",
        type: "normal",
        damageClass: "status",
        learnMethod: "machine",
        levelLearnedAt: 0,
        versionGroup: "red-blue",
        generation: 1,
      },
    ];

    const diffs = buildGenerationGameplayDiffs(rawPokemon, 1, allMoves);
    const findMove = (gen, slug) =>
      diffs.find((d) => d.generation === gen).moves.find((m) => m.slug === slug);

    assert.equal(findMove(3, "fire-punch").damageClass, "special");
    assert.equal(findMove(4, "fire-punch").damageClass, "physical");

    assert.equal(findMove(3, "shadow-ball").damageClass, "physical");
    assert.equal(findMove(4, "shadow-ball").damageClass, "special");

    assert.equal(findMove(1, "bite").type, "normal");
    assert.equal(findMove(1, "bite").damageClass, "physical");
    assert.equal(findMove(2, "bite").type, "dark");
    assert.equal(findMove(2, "bite").damageClass, "special");
    assert.equal(findMove(4, "bite").type, "dark");
    assert.equal(findMove(4, "bite").damageClass, "physical");

    assert.equal(findMove(1, "swords-dance").damageClass, "status");
  });

  it("mapeia detalhes de um golpe substituindo $effect_chance e pegando a descrição mais recente", () => {
    const rawFlamethrower = {
      id: 53,
      name: "flamethrower",
      names: [{ name: "Flamethrower", language: { name: "en" } }],
      type: { name: "fire" },
      damage_class: { name: "special" },
      power: 90,
      accuracy: 100,
      pp: 15,
      priority: 0,
      effect_chance: 10,
      target: { name: "selected-pokemon" },
      generation: { name: "generation-i" },
      effect_entries: [
        {
          language: { name: "en" },
          short_effect: "Has a $effect_chance% chance to burn the target.",
          effect: "Inflicts regular damage.\nHas a $effect_chance% chance to burn the target.",
        },
      ],
      flavor_text_entries: [
        {
          language: { name: "en" },
          flavor_text: "An attack that may\ninflict a burn.",
          version_group: { name: "gold-silver" },
        },
        {
          language: { name: "en" },
          flavor_text: "The target is scorched with an intense\fblast of fire.",
          version_group: { name: "scarlet-violet" },
        },
      ],
      stat_changes: [],
      meta: {
        ailment: { name: "burn" },
        ailment_chance: 10,
        flinch_chance: 0,
        crit_rate: 0,
        drain: 0,
        healing: 0,
        min_hits: null,
        max_hits: null,
        min_turns: null,
        max_turns: null,
        stat_chance: 0,
      },
    };

    const mapped = mapRawMoveDetail(rawFlamethrower);
    assert.equal(mapped.name, "Flamethrower");
    assert.equal(mapped.type, "fire");
    assert.equal(mapped.damageClass, "special");
    assert.equal(mapped.power, 90);
    assert.equal(mapped.accuracy, 100);
    assert.equal(mapped.pp, 15);
    assert.equal(mapped.introducedGeneration, 1);
    assert.equal(mapped.shortEffect, "Has a 10% chance to burn the target.");
    assert.equal(mapped.effect, "Inflicts regular damage. Has a 10% chance to burn the target.");
    assert.equal(mapped.flavorText, "The target is scorched with an intense blast of fire.");
    assert.equal(mapped.meta.ailment, "burn");
  });

  it("mapeia detalhes de uma habilidade incluindo histórico de mudanças e fallback de flavor text", () => {
    const rawIntimidate = {
      id: 22,
      name: "intimidate",
      names: [{ name: "Intimidate", language: { name: "en" } }],
      generation: { name: "generation-iii" },
      is_main_series: true,
      effect_entries: [
        {
          language: { name: "en" },
          short_effect: "Lowers opponents' Attack one stage upon entering battle.",
          effect: "When this Pokémon enters battle, the opponent's Attack is lowered by one stage.",
        },
      ],
      flavor_text_entries: [
        {
          language: { name: "en" },
          flavor_text: "The Pokémon intimidates opposing Pokémon\nupon entering battle.",
          version_group: { name: "scarlet-violet" },
        },
      ],
      effect_changes: [
        {
          version_group: { name: "black-white" },
          effect_entries: [
            {
              language: { name: "en" },
              effect: "Does not trigger against Substitute in older mechanics.",
            },
          ],
        },
      ],
      pokemon: [{ pokemon: { name: "gyarados" } }, { pokemon: { name: "arcanine" } }],
    };

    const mapped = mapRawAbilityDetail(rawIntimidate);
    assert.equal(mapped.name, "Intimidate");
    assert.equal(mapped.introducedGeneration, 3);
    assert.equal(mapped.shortEffect, "Lowers opponents' Attack one stage upon entering battle.");
    assert.equal(
      mapped.flavorText,
      "The Pokémon intimidates opposing Pokémon upon entering battle.",
    );
    assert.equal(mapped.effectChanges.length, 1);
    assert.equal(mapped.effectChanges[0].generation, 5);
    assert.equal(mapped.pokemonCount, 2);
  });
});
