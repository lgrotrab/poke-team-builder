import { describe, expect, it } from "vitest";
import {
  buildCatalogEntries,
  buildGenerationGameplayDiffs,
  detectRegionalForm,
  detectSpecialFormFlags,
  extractIdFromUrl,
  extractRegionalFormOptions,
  formatPokemonDisplayName,
  getFallbackSpriteUrl,
  getOfficialArtworkUrl,
  mapRawAbilityDetail,
  mapRawEncounters,
  mapRawEvolutionChain,
  mapRawMoveDetail,
  mapRawPokemonToSummary,
  mapRawStats,
  toTitleCaseSlug,
} from "@/lib/pokemon-mappers";

describe("mapeadores de catálogo, formas e textos (lib/pokemon-mappers)", () => {
  it("extrai IDs de URLs e gera caminhos locais de sprites apenas para IDs válidos", () => {
    expect(extractIdFromUrl("/api/data/pokemon/25/")).toBe(25);
    expect(extractIdFromUrl("/api/data/pokemon/sem-id")).toBe(0);

    expect(getOfficialArtworkUrl(25)).toBe("/sprites/official-artwork/25.webp");
    expect(getFallbackSpriteUrl(25)).toBe("/sprites/front-default/25.webp");
    expect(getOfficialArtworkUrl(0)).toBeNull();
    expect(getFallbackSpriteUrl(-5)).toBeNull();
  });

  it("detecta formas regionais jogáveis e filtra formas cosméticas ou especiais", () => {
    expect(detectRegionalForm("vulpix-alola")).toBe("alola");
    expect(detectRegionalForm("ponyta-galar")).toBe("galar");
    expect(detectRegionalForm("growlithe-hisui")).toBe("hisui");
    expect(detectRegionalForm("wooper-paldea")).toBe("paldea");
    expect(detectRegionalForm("tauros-paldea-blaze-breed")).toBe("paldea");
    expect(detectRegionalForm("darmanitan-galar-standard")).toBe("galar");

    // Excluídas do catálogo principal
    expect(detectRegionalForm("pikachu-alola-cap")).toBeNull();
    expect(detectRegionalForm("raticate-totem-alola")).toBeNull();
    expect(detectRegionalForm("darmanitan-galar-zen")).toBeNull();
    expect(detectRegionalForm("charizard-gmax")).toBeNull();
    expect(detectRegionalForm("pikachu")).toBeNull();
  });

  it("formata nomes oficiais especiais e sufixos de formas regionais", () => {
    expect(toTitleCaseSlug("mr-mime")).toBe("Mr. Mime");
    expect(toTitleCaseSlug("nidoran-f")).toBe("Nidoran♀");
    expect(toTitleCaseSlug("flabebe")).toBe("Flabébé");
    expect(toTitleCaseSlug("solar-beam")).toBe("Solar Beam");

    expect(formatPokemonDisplayName("vulpix-alola", "alola")).toBe("Vulpix (Alola)");
    expect(formatPokemonDisplayName("darmanitan-galar-standard", "galar")).toBe(
      "Darmanitan (Galar)",
    );
    expect(formatPokemonDisplayName("tauros-paldea-blaze-breed", "paldea")).toBe(
      "Tauros (Paldea - Blaze Breed)",
    );
  });

  it("ordena o catálogo pela Pokédex Nacional posicionando formas regionais logo após a base", () => {
    const catalog = buildCatalogEntries([
      { name: "vulpix-alola", url: "/api/data/pokemon/10103/" },
      { name: "pikachu-alola-cap", url: "/api/data/pokemon/10148/" },
      { name: "charizard", url: "/api/data/pokemon/6/" },
      { name: "vulpix", url: "/api/data/pokemon/37/" },
      { name: "wooper-paldea", url: "/api/data/pokemon/10253/" },
      { name: "wooper", url: "/api/data/pokemon/194/" },
    ]);

    expect(catalog.map((entry) => entry.slug)).toEqual([
      "charizard",
      "vulpix",
      "vulpix-alola",
      "wooper",
      "wooper-paldea",
    ]);
    expect(catalog[2]).toMatchObject({
      nationalDexNumber: 37,
      regionalForm: "alola",
      introducedGeneration: 7,
      displayName: "Vulpix (Alola)",
    });
  });

  it("mapeia atributos, BST e resumo do Pokémon respeitando ordem de slots e fallback de sprites", () => {
    const { stats, bst } = mapRawStats([
      { base_stat: 35, stat: { name: "hp" } },
      { base_stat: 55, stat: { name: "attack" } },
      { base_stat: 40, stat: { name: "defense" } },
      { base_stat: 50, stat: { name: "special-attack" } },
      { base_stat: 50, stat: { name: "special-defense" } },
      { base_stat: 90, stat: { name: "speed" } },
    ]);

    expect(stats.speed).toBe(90);
    expect(bst).toBe(320);

    const summary = mapRawPokemonToSummary({
      id: 6,
      name: "charizard",
      species: { name: "charizard", url: "/api/data/pokemon-species/6/" },
      types: [
        { slot: 2, type: { name: "flying" } },
        { slot: 1, type: { name: "fire" } },
      ],
      stats: [{ base_stat: 78, stat: { name: "hp" } }],
      sprites: {
        front_default: "/sprites/front-default/6.webp",
        other: { "official-artwork": { front_default: null } },
      },
    });

    expect(summary.types).toEqual(["fire", "flying"]);
    expect(summary.spriteUrl).toBe("/sprites/front-default/6.webp");
    expect(summary.introducedGeneration).toBe(1);
  });

  it("mapeia árvore evolutiva ramificada, encontros agrupados e seletores de formas", () => {
    const chain = mapRawEvolutionChain({
      species: { name: "eevee", url: "/api/data/pokemon-species/133/" },
      evolution_details: [],
      evolves_to: [
        {
          species: { name: "vaporeon", url: "/api/data/pokemon-species/134/" },
          evolution_details: [
            {
              min_level: null,
              item: { name: "water-stone" },
              held_item: null,
              min_happiness: null,
              min_affection: null,
              known_move: null,
              known_move_type: null,
              time_of_day: "",
              location: null,
              needs_overworld_rain: false,
              turn_upside_down: false,
              trigger: { name: "use-item" },
            },
          ],
          evolves_to: [],
        },
        {
          species: { name: "umbreon", url: "/api/data/pokemon-species/197/" },
          evolution_details: [
            {
              min_level: null,
              item: null,
              held_item: null,
              min_happiness: 160,
              min_affection: null,
              known_move: null,
              known_move_type: null,
              time_of_day: "night",
              location: null,
              needs_overworld_rain: false,
              turn_upside_down: false,
              trigger: { name: "level-up" },
            },
          ],
          evolves_to: [],
        },
      ],
    });

    expect(chain.speciesId).toBe(133);
    expect(chain.evolvesTo[0].conditionLabel).toBe("Water Stone");
    expect(chain.evolvesTo[1].conditionLabel).toBe("Friendship • Night");

    const encounters = mapRawEncounters([
      {
        location_area: { name: "viridian-forest-area" },
        version_details: [{ version: { name: "red" } }, { version: { name: "blue" } }],
      },
      {
        location_area: { name: "viridian-forest-area" },
        version_details: [{ version: { name: "yellow" } }],
      },
    ]);
    expect(encounters).toEqual([
      {
        areaSlug: "viridian-forest-area",
        areaName: "Viridian Forest",
        versions: ["Red", "Blue", "Yellow"],
      },
    ]);

    const species = {
      varieties: [
        {
          is_default: false,
          pokemon: { name: "charizard-mega-x", url: "/api/data/pokemon/10034/" },
        },
        { is_default: false, pokemon: { name: "charizard-gmax", url: "/api/data/pokemon/10196/" } },
        { is_default: true, pokemon: { name: "charizard", url: "/api/data/pokemon/6/" } },
      ],
    };
    expect(extractRegionalFormOptions(species)).toHaveLength(1);
    expect(detectSpecialFormFlags(species)).toEqual({
      hasMegaEvolution: true,
      hasGigantamax: true,
    });
  });

  it("reconstrói diferenças históricas entre gerações (tipagem, abilities e golpes)", () => {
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
        { slot: 2, is_hidden: false, ability: { name: "magic-guard" } },
        { slot: 3, is_hidden: true, ability: { name: "friend-guard" } },
      ],
      past_abilities: [
        {
          generation: { name: "generation-iii" },
          abilities: [{ slot: 2, is_hidden: false, ability: null }],
        },
      ],
    };

    const allMoves = [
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
    ];

    const diffs = buildGenerationGameplayDiffs(rawClefairy, 1, allMoves);
    const byGen = new Map(diffs.map((entry) => [entry.generation, entry]));

    // Gen 1: era Normal, sem abilities, Bite era Normal/Physical
    expect(byGen.get(1).types).toEqual(["normal"]);
    expect(byGen.get(1).abilities).toEqual([]);
    expect(byGen.get(1).moves[0]).toMatchObject({ type: "normal", damageClass: "physical" });

    // Gen 2: Bite passou a Dark, e nas Gens 2-3 Dark era Special
    expect(byGen.get(2).moves[0]).toMatchObject({ type: "dark", damageClass: "special" });

    // Gen 3: sem Magic Guard (slot 2 era null) e sem Hidden Ability
    expect(byGen.get(3).abilities.map((a) => a.slug)).toEqual(["cute-charm"]);

    // Gen 4: ganha Magic Guard, ainda sem Hidden Ability
    expect(byGen.get(4).abilities.map((a) => a.slug)).toEqual(["cute-charm", "magic-guard"]);

    // Gen 5: ganha Hidden Ability, mas ainda era Normal
    expect(byGen.get(5).types).toEqual(["normal"]);
    expect(byGen.get(5).abilities.map((a) => a.slug)).toEqual([
      "cute-charm",
      "magic-guard",
      "friend-guard",
    ]);

    // Gen 6+: passou a ser Fairy
    expect(byGen.get(6).types).toEqual(["fairy"]);
  });

  it("formata detalhes de golpe e habilidade substituindo $effect_chance e pegando o texto mais recente", () => {
    const move = mapRawMoveDetail({
      id: 85,
      name: "thunderbolt",
      names: [{ language: { name: "en" }, name: "Thunderbolt" }],
      type: { name: "electric" },
      damage_class: { name: "special" },
      power: 90,
      accuracy: 100,
      pp: 15,
      priority: 0,
      effect_chance: 10,
      generation: { name: "generation-i" },
      effect_entries: [
        {
          language: { name: "en" },
          short_effect: "Has a $effect_chance% chance\nto paralyze.",
          effect: "Inflicts damage with $effect_chance%\fchance.",
        },
      ],
      flavor_text_entries: [
        { language: { name: "en" }, version_group: { name: "red-blue" }, flavor_text: "Old text" },
        {
          language: { name: "en" },
          version_group: { name: "scarlet-violet" },
          flavor_text: "Latest\ntext.",
        },
      ],
      stat_changes: [{ stat: { name: "speed" }, change: 0 }],
      meta: { ailment: { name: "paralysis" }, ailment_chance: 10 },
    });

    expect(move.shortEffect).toBe("Has a 10% chance to paralyze.");
    expect(move.effect).toBe("Inflicts damage with 10% chance.");
    expect(move.flavorText).toBe("Latest text.");
    expect(move.statChanges).toEqual([]);
    expect(move.meta.ailment).toBe("paralysis");

    const ability = mapRawAbilityDetail({
      id: 9,
      name: "static",
      names: [{ language: { name: "en" }, name: "Static" }],
      generation: { name: "generation-iii" },
      is_main_series: true,
      effect_entries: [
        {
          language: { name: "en" },
          short_effect: "May paralyze\fon contact.",
          effect: "Full text",
        },
      ],
      flavor_text_entries: [],
      effect_changes: [
        {
          version_group: { name: "emerald" },
          effect_entries: [{ language: { name: "en" }, effect: "Attracts Electric\nPokemon." }],
        },
      ],
      pokemon: [{ pokemon: { name: "pikachu" } }, { pokemon: { name: "raichu" } }],
    });

    expect(ability.shortEffect).toBe("May paralyze on contact.");
    expect(ability.pokemonCount).toBe(2);
    expect(ability.effectChanges).toEqual([
      { versionGroup: "Emerald", generation: 3, effect: "Attracts Electric Pokemon." },
    ]);
  });
});
