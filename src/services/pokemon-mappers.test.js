import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildCatalogEntries,
  buildGenerationGameplayDiffs,
  detectSpecialFormFlags,
  mapRawEncounters,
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
});
