-- Carga de dados experimentais (falsos) para testes completos no PostgreSQL 19
-- Cobre todas as tabelas, fluxos da aplicação (Pokédex, detalhes e Team Builder)
-- e todos os casos de borda reais identificados no data/pokeapi.sqlite:
-- 1) Recurso singleton (meta)
-- 2) Todos os 18 tipos + categorias de golpe (exigidos pelo Team Builder e índice de moves)
-- 3) 9 Pokémon experimentais (6 formas finais na Gen 1 + 1 na Gen 2 + 1 pré-evolução + 1 forma regional Alola)
-- 4) Recurso sem slug / slug NULL (evolution-chain)
-- 5) Slug duplicado no mesmo recurso para validar desempate pelo menor ID (item "test-berry")
-- 6) ID negativo (move-ailment/-1)
-- 7) Sub-recursos vinculados ao registro pai (pokemon/<id>/encounters)
-- 8) Recursos de geração 8/9, version-group e pokedex para filtros de gerações recentes

BEGIN;

TRUNCATE TABLE subresources, entries, resources, sync_metadata RESTART IDENTITY CASCADE;

-- 1. Recursos (1 singleton + 13 coleções = 14 recursos)
INSERT INTO resources (name, is_singleton, record_count, payload) VALUES
  (
    'meta',
    TRUE,
    0,
    '{
      "deploy_date": "1800000000",
      "hash": "fake000000000000000000000000000000000002",
      "tag": "fake-test-seed"
    }'::jsonb
  ),
  ('ability', FALSE, 3, NULL),
  ('evolution-chain', FALSE, 1, NULL),
  ('generation', FALSE, 2, NULL),
  ('item', FALSE, 2, NULL),
  ('location-area', FALSE, 1, NULL),
  ('move', FALSE, 5, NULL),
  ('move-ailment', FALSE, 1, NULL),
  ('move-damage-class', FALSE, 3, NULL),
  ('pokedex', FALSE, 1, NULL),
  ('pokemon', FALSE, 9, NULL),
  ('pokemon-species', FALSE, 8, NULL),
  ('type', FALSE, 18, NULL),
  ('version-group', FALSE, 1, NULL);

-- 2. Categorias de golpe (move-damage-class)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'move-damage-class',
    1,
    'status',
    '{
      "id": 1,
      "name": "status",
      "moves": []
    }'::jsonb
  ),
  (
    'move-damage-class',
    2,
    'physical',
    '{
      "id": 2,
      "name": "physical",
      "moves": [
        { "name": "iron-claw", "url": "/api/data/move/2/" },
        { "name": "ember-dash", "url": "/api/data/move/4/" },
        { "name": "leaf-whip", "url": "/api/data/move/5/" }
      ]
    }'::jsonb
  ),
  (
    'move-damage-class',
    3,
    'special',
    '{
      "id": 3,
      "name": "special",
      "moves": [
        { "name": "spark-jolt", "url": "/api/data/move/1/" },
        { "name": "aqua-burst", "url": "/api/data/move/3/" }
      ]
    }'::jsonb
  );

-- 3. Todos os 18 tipos Pokémon (exigidos por getAllPokemonTypesIndex e getMoveMetadataIndex)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'type',
    1,
    'normal',
    '{
      "id": 1,
      "name": "normal",
      "moves": [],
      "pokemon": [{ "slot": 1, "pokemon": { "name": "galefalcon", "url": "/api/data/pokemon/18/" } }]
    }'::jsonb
  ),
  ('type', 2, 'fighting', '{"id": 2, "name": "fighting", "moves": [], "pokemon": []}'::jsonb),
  (
    'type',
    3,
    'flying',
    '{
      "id": 3,
      "name": "flying",
      "moves": [],
      "pokemon": [
        { "slot": 2, "pokemon": { "name": "emberdrake", "url": "/api/data/pokemon/6/" } },
        { "slot": 2, "pokemon": { "name": "galefalcon", "url": "/api/data/pokemon/18/" } }
      ]
    }'::jsonb
  ),
  (
    'type',
    4,
    'poison',
    '{
      "id": 4,
      "name": "poison",
      "moves": [],
      "pokemon": [
        { "slot": 2, "pokemon": { "name": "floravine", "url": "/api/data/pokemon/3/" } },
        { "slot": 2, "pokemon": { "name": "terraknight", "url": "/api/data/pokemon/34/" } }
      ]
    }'::jsonb
  ),
  (
    'type',
    5,
    'ground',
    '{
      "id": 5,
      "name": "ground",
      "moves": [],
      "pokemon": [{ "slot": 1, "pokemon": { "name": "terraknight", "url": "/api/data/pokemon/34/" } }]
    }'::jsonb
  ),
  ('type', 6, 'rock', '{"id": 6, "name": "rock", "moves": [], "pokemon": []}'::jsonb),
  ('type', 7, 'bug', '{"id": 7, "name": "bug", "moves": [], "pokemon": []}'::jsonb),
  ('type', 8, 'ghost', '{"id": 8, "name": "ghost", "moves": [], "pokemon": []}'::jsonb),
  (
    'type',
    9,
    'steel',
    '{
      "id": 9,
      "name": "steel",
      "moves": [{ "name": "iron-claw", "url": "/api/data/move/2/" }],
      "pokemon": [{ "slot": 2, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/26/" } }]
    }'::jsonb
  ),
  (
    'type',
    10,
    'fire',
    '{
      "id": 10,
      "name": "fire",
      "moves": [{ "name": "ember-dash", "url": "/api/data/move/4/" }],
      "pokemon": [{ "slot": 1, "pokemon": { "name": "emberdrake", "url": "/api/data/pokemon/6/" } }]
    }'::jsonb
  ),
  (
    'type',
    11,
    'water',
    '{
      "id": 11,
      "name": "water",
      "moves": [{ "name": "aqua-burst", "url": "/api/data/move/3/" }],
      "pokemon": [{ "slot": 1, "pokemon": { "name": "aquashell", "url": "/api/data/pokemon/9/" } }]
    }'::jsonb
  ),
  (
    'type',
    12,
    'grass',
    '{
      "id": 12,
      "name": "grass",
      "moves": [{ "name": "leaf-whip", "url": "/api/data/move/5/" }],
      "pokemon": [{ "slot": 1, "pokemon": { "name": "floravine", "url": "/api/data/pokemon/3/" } }]
    }'::jsonb
  ),
  (
    'type',
    13,
    'electric',
    '{
      "id": 13,
      "name": "electric",
      "moves": [{ "name": "spark-jolt", "url": "/api/data/move/1/" }],
      "pokemon": [
        { "slot": 1, "pokemon": { "name": "sparkit", "url": "/api/data/pokemon/1/" } },
        { "slot": 1, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/26/" } },
        { "slot": 2, "pokemon": { "name": "frosthorn", "url": "/api/data/pokemon/154/" } },
        { "slot": 1, "pokemon": { "name": "sparkit-alola", "url": "/api/data/pokemon/10001/" } }
      ]
    }'::jsonb
  ),
  ('type', 14, 'psychic', '{"id": 14, "name": "psychic", "moves": [], "pokemon": []}'::jsonb),
  (
    'type',
    15,
    'ice',
    '{
      "id": 15,
      "name": "ice",
      "moves": [],
      "pokemon": [
        { "slot": 1, "pokemon": { "name": "frosthorn", "url": "/api/data/pokemon/154/" } },
        { "slot": 2, "pokemon": { "name": "sparkit-alola", "url": "/api/data/pokemon/10001/" } }
      ]
    }'::jsonb
  ),
  ('type', 16, 'dragon', '{"id": 16, "name": "dragon", "moves": [], "pokemon": []}'::jsonb),
  ('type', 17, 'dark', '{"id": 17, "name": "dark", "moves": [], "pokemon": []}'::jsonb),
  ('type', 18, 'fairy', '{"id": 18, "name": "fairy", "moves": [], "pokemon": []}'::jsonb);

-- 4. Golpes experimentais (move)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'move',
    1,
    'spark-jolt',
    '{
      "id": 1,
      "name": "spark-jolt",
      "accuracy": 100,
      "effect_chance": 10,
      "pp": 15,
      "priority": 0,
      "power": 90,
      "damage_class": { "name": "special", "url": "/api/data/move-damage-class/3/" },
      "type": { "name": "electric", "url": "/api/data/type/13/" },
      "generation": { "name": "generation-i", "url": "/api/data/generation/1/" },
      "target": { "name": "selected-pokemon", "url": "/api/data/move-target/10/" },
      "effect_entries": [
        {
          "effect": "Inflicts regular electric damage with a 10% chance to paralyze the target.",
          "short_effect": "Has a 10% chance to paralyze the target.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "flavor_text_entries": [
        {
          "flavor_text": "A synthetic test jolt of electricity.",
          "language": { "name": "en", "url": "/api/data/language/9/" },
          "version_group": { "name": "scarlet-violet", "url": "/api/data/version-group/1/" }
        }
      ]
    }'::jsonb
  ),
  (
    'move',
    2,
    'iron-claw',
    '{
      "id": 2,
      "name": "iron-claw",
      "accuracy": 95,
      "effect_chance": 20,
      "pp": 15,
      "priority": 0,
      "power": 80,
      "damage_class": { "name": "physical", "url": "/api/data/move-damage-class/2/" },
      "type": { "name": "steel", "url": "/api/data/type/9/" },
      "generation": { "name": "generation-ii", "url": "/api/data/generation/2/" },
      "target": { "name": "selected-pokemon", "url": "/api/data/move-target/10/" },
      "effect_entries": [
        {
          "effect": "Slashes the target with hardened metallic claws.",
          "short_effect": "Inflicts regular steel damage.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "flavor_text_entries": []
    }'::jsonb
  ),
  (
    'move',
    3,
    'aqua-burst',
    '{
      "id": 3,
      "name": "aqua-burst",
      "accuracy": 100,
      "effect_chance": null,
      "pp": 15,
      "priority": 0,
      "power": 85,
      "damage_class": { "name": "special", "url": "/api/data/move-damage-class/3/" },
      "type": { "name": "water", "url": "/api/data/type/11/" },
      "generation": { "name": "generation-i", "url": "/api/data/generation/1/" },
      "target": { "name": "selected-pokemon", "url": "/api/data/move-target/10/" },
      "effect_entries": [
        {
          "effect": "Fires a pressurized burst of water at the target.",
          "short_effect": "Inflicts regular water damage.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "flavor_text_entries": []
    }'::jsonb
  ),
  (
    'move',
    4,
    'ember-dash',
    '{
      "id": 4,
      "name": "ember-dash",
      "accuracy": 100,
      "effect_chance": 10,
      "pp": 20,
      "priority": 1,
      "power": 65,
      "damage_class": { "name": "physical", "url": "/api/data/move-damage-class/2/" },
      "type": { "name": "fire", "url": "/api/data/type/10/" },
      "generation": { "name": "generation-i", "url": "/api/data/generation/1/" },
      "target": { "name": "selected-pokemon", "url": "/api/data/move-target/10/" },
      "effect_entries": [
        {
          "effect": "Charges at the foe cloaked in sparks and flame.",
          "short_effect": "Usually goes first and may burn the target.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "flavor_text_entries": []
    }'::jsonb
  ),
  (
    'move',
    5,
    'leaf-whip',
    '{
      "id": 5,
      "name": "leaf-whip",
      "accuracy": 100,
      "effect_chance": null,
      "pp": 25,
      "priority": 0,
      "power": 55,
      "damage_class": { "name": "physical", "url": "/api/data/move-damage-class/2/" },
      "type": { "name": "grass", "url": "/api/data/type/12/" },
      "generation": { "name": "generation-i", "url": "/api/data/generation/1/" },
      "target": { "name": "selected-pokemon", "url": "/api/data/move-target/10/" },
      "effect_entries": [
        {
          "effect": "Strikes the target with slender vines.",
          "short_effect": "Inflicts regular grass damage.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "flavor_text_entries": []
    }'::jsonb
  );

-- 5. Habilidades experimentais (ability)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'ability',
    1,
    'static-coat',
    '{
      "id": 1,
      "name": "static-coat",
      "is_main_series": true,
      "generation": { "name": "generation-iii", "url": "/api/data/generation/3/" },
      "pokemon": [
        { "is_hidden": false, "slot": 1, "pokemon": { "name": "sparkit", "url": "/api/data/pokemon/1/" } },
        { "is_hidden": false, "slot": 1, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/26/" } }
      ],
      "effect_entries": [
        {
          "effect": "May paralyze attackers that make direct contact.",
          "short_effect": "Contact may paralyze the attacker.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "effect_changes": [],
      "flavor_text_entries": [
        {
          "flavor_text": "Static charge clings to the body.",
          "language": { "name": "en", "url": "/api/data/language/9/" },
          "version_group": { "name": "scarlet-violet", "url": "/api/data/version-group/1/" }
        }
      ]
    }'::jsonb
  ),
  (
    'ability',
    2,
    'torrent-heart',
    '{
      "id": 2,
      "name": "torrent-heart",
      "is_main_series": true,
      "generation": { "name": "generation-iii", "url": "/api/data/generation/3/" },
      "pokemon": [
        { "is_hidden": false, "slot": 1, "pokemon": { "name": "aquashell", "url": "/api/data/pokemon/9/" } }
      ],
      "effect_entries": [
        {
          "effect": "Powers up Water-type moves when HP is low.",
          "short_effect": "Boosts Water moves in a pinch.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "effect_changes": [],
      "flavor_text_entries": []
    }'::jsonb
  ),
  (
    'ability',
    3,
    'blaze-spirit',
    '{
      "id": 3,
      "name": "blaze-spirit",
      "is_main_series": true,
      "generation": { "name": "generation-iii", "url": "/api/data/generation/3/" },
      "pokemon": [
        { "is_hidden": false, "slot": 1, "pokemon": { "name": "emberdrake", "url": "/api/data/pokemon/6/" } }
      ],
      "effect_entries": [
        {
          "effect": "Powers up Fire-type moves when HP is low.",
          "short_effect": "Boosts Fire moves in a pinch.",
          "language": { "name": "en", "url": "/api/data/language/9/" }
        }
      ],
      "effect_changes": [],
      "flavor_text_entries": []
    }'::jsonb
  );

-- 6. Área de captura, gerações 8/9, version-group e pokedex
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'location-area',
    1,
    'test-meadow-area',
    '{
      "id": 1,
      "name": "test-meadow-area",
      "location": { "name": "test-meadow", "url": "/api/data/location/1/" }
    }'::jsonb
  ),
  (
    'pokedex',
    1,
    'experimental-dex',
    '{
      "id": 1,
      "name": "experimental-dex",
      "pokemon_entries": [
        { "entry_number": 1, "pokemon_species": { "name": "sparkit", "url": "/api/data/pokemon-species/1/" } },
        { "entry_number": 2, "pokemon_species": { "name": "floravine", "url": "/api/data/pokemon-species/3/" } },
        { "entry_number": 3, "pokemon_species": { "name": "emberdrake", "url": "/api/data/pokemon-species/6/" } },
        { "entry_number": 4, "pokemon_species": { "name": "aquashell", "url": "/api/data/pokemon-species/9/" } },
        { "entry_number": 5, "pokemon_species": { "name": "galefalcon", "url": "/api/data/pokemon-species/18/" } },
        { "entry_number": 6, "pokemon_species": { "name": "voltlynx", "url": "/api/data/pokemon-species/26/" } },
        { "entry_number": 7, "pokemon_species": { "name": "terraknight", "url": "/api/data/pokemon-species/34/" } },
        { "entry_number": 8, "pokemon_species": { "name": "frosthorn", "url": "/api/data/pokemon-species/154/" } }
      ]
    }'::jsonb
  ),
  (
    'version-group',
    1,
    'scarlet-violet',
    '{
      "id": 1,
      "name": "scarlet-violet",
      "pokedexes": [{ "name": "experimental-dex", "url": "/api/data/pokedex/1/" }]
    }'::jsonb
  ),
  (
    'generation',
    8,
    'generation-viii',
    '{
      "id": 8,
      "name": "generation-viii",
      "pokemon_species": [],
      "version_groups": [{ "name": "scarlet-violet", "url": "/api/data/version-group/1/" }]
    }'::jsonb
  ),
  (
    'generation',
    9,
    'generation-ix',
    '{
      "id": 9,
      "name": "generation-ix",
      "pokemon_species": [],
      "version_groups": [{ "name": "scarlet-violet", "url": "/api/data/version-group/1/" }]
    }'::jsonb
  );

-- 7. Casos de borda: ID negativo, slug duplicado e slug NULL
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'move-ailment',
    -1,
    'unknown',
    '{
      "id": -1,
      "name": "unknown",
      "moves": []
    }'::jsonb
  ),
  (
    'item',
    100,
    'test-berry',
    '{
      "id": 100,
      "name": "test-berry",
      "cost": 20,
      "category": { "name": "type-protection", "url": "/api/data/item-category/7/" }
    }'::jsonb
  ),
  (
    'item',
    200,
    'test-berry',
    '{
      "id": 200,
      "name": "test-berry",
      "cost": 80,
      "category": { "name": "type-protection", "url": "/api/data/item-category/7/" }
    }'::jsonb
  ),
  (
    'evolution-chain',
    1,
    NULL,
    '{
      "id": 1,
      "baby_trigger_item": null,
      "chain": {
        "is_baby": false,
        "species": { "name": "sparkit", "url": "/api/data/pokemon-species/1/" },
        "evolution_details": [],
        "evolves_to": [
          {
            "is_baby": false,
            "species": { "name": "voltlynx", "url": "/api/data/pokemon-species/26/" },
            "evolution_details": [{ "min_level": 24, "trigger": { "name": "level-up" } }],
            "evolves_to": []
          }
        ]
      }
    }'::jsonb
  );

-- 8. Espécies experimentais (pokemon-species)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'pokemon-species',
    1,
    'sparkit',
    '{
      "id": 1,
      "name": "sparkit",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": { "url": "/api/data/evolution-chain/1/" },
      "varieties": [
        { "is_default": true, "pokemon": { "name": "sparkit", "url": "/api/data/pokemon/1/" } },
        { "is_default": false, "pokemon": { "name": "sparkit-alola", "url": "/api/data/pokemon/10001/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    3,
    'floravine',
    '{
      "id": 3,
      "name": "floravine",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "floravine", "url": "/api/data/pokemon/3/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    6,
    'emberdrake',
    '{
      "id": 6,
      "name": "emberdrake",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "emberdrake", "url": "/api/data/pokemon/6/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    9,
    'aquashell',
    '{
      "id": 9,
      "name": "aquashell",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "aquashell", "url": "/api/data/pokemon/9/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    18,
    'galefalcon',
    '{
      "id": 18,
      "name": "galefalcon",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "galefalcon", "url": "/api/data/pokemon/18/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    26,
    'voltlynx',
    '{
      "id": 26,
      "name": "voltlynx",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": { "url": "/api/data/evolution-chain/1/" },
      "varieties": [
        { "is_default": true, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/26/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    34,
    'terraknight',
    '{
      "id": 34,
      "name": "terraknight",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "terraknight", "url": "/api/data/pokemon/34/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    154,
    'frosthorn',
    '{
      "id": 154,
      "name": "frosthorn",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "frosthorn", "url": "/api/data/pokemon/154/" } }
      ]
    }'::jsonb
  );

-- 9. Pokémon experimentais (IDs escolhidos para compatibilidade com regras de evolução/geração)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'pokemon',
    1,
    'sparkit',
    '{
      "id": 1,
      "name": "sparkit",
      "height": 4,
      "weight": 60,
      "is_default": true,
      "species": { "name": "sparkit", "url": "/api/data/pokemon-species/1/" },
      "location_area_encounters": "/api/data/pokemon/1/encounters",
      "types": [{ "slot": 1, "type": { "name": "electric", "url": "/api/data/type/13/" } }],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 45, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 55, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 40, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 65, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 50, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 85, "effort": 1, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "spark-jolt", "url": "/api/data/move/1/" },
          "version_group_details": [
            {
              "level_learned_at": 12,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/25.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/25.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    3,
    'floravine',
    '{
      "id": 3,
      "name": "floravine",
      "height": 20,
      "weight": 1000,
      "is_default": true,
      "species": { "name": "floravine", "url": "/api/data/pokemon-species/3/" },
      "location_area_encounters": "/api/data/pokemon/3/encounters",
      "types": [
        { "slot": 1, "type": { "name": "grass", "url": "/api/data/type/12/" } },
        { "slot": 2, "type": { "name": "poison", "url": "/api/data/type/4/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 80, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 82, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 83, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 100, "effort": 2, "stat": { "name": "special-attack" } },
        { "base_stat": 100, "effort": 1, "stat": { "name": "special-defense" } },
        { "base_stat": 80, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "leaf-whip", "url": "/api/data/move/5/" },
          "version_group_details": [
            {
              "level_learned_at": 15,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/3.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/3.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    6,
    'emberdrake',
    '{
      "id": 6,
      "name": "emberdrake",
      "height": 17,
      "weight": 905,
      "is_default": true,
      "species": { "name": "emberdrake", "url": "/api/data/pokemon-species/6/" },
      "location_area_encounters": "/api/data/pokemon/6/encounters",
      "types": [
        { "slot": 1, "type": { "name": "fire", "url": "/api/data/type/10/" } },
        { "slot": 2, "type": { "name": "flying", "url": "/api/data/type/3/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "blaze-spirit", "url": "/api/data/ability/3/" } }
      ],
      "stats": [
        { "base_stat": 78, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 84, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 78, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 109, "effort": 3, "stat": { "name": "special-attack" } },
        { "base_stat": 85, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 100, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "ember-dash", "url": "/api/data/move/4/" },
          "version_group_details": [
            {
              "level_learned_at": 18,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/6.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/6.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    9,
    'aquashell',
    '{
      "id": 9,
      "name": "aquashell",
      "height": 16,
      "weight": 855,
      "is_default": true,
      "species": { "name": "aquashell", "url": "/api/data/pokemon-species/9/" },
      "location_area_encounters": "/api/data/pokemon/9/encounters",
      "types": [{ "slot": 1, "type": { "name": "water", "url": "/api/data/type/11/" } }],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "torrent-heart", "url": "/api/data/ability/2/" } }
      ],
      "stats": [
        { "base_stat": 79, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 83, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 100, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 85, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 105, "effort": 3, "stat": { "name": "special-defense" } },
        { "base_stat": 78, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "aqua-burst", "url": "/api/data/move/3/" },
          "version_group_details": [
            {
              "level_learned_at": 20,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/9.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/9.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    18,
    'galefalcon',
    '{
      "id": 18,
      "name": "galefalcon",
      "height": 15,
      "weight": 395,
      "is_default": true,
      "species": { "name": "galefalcon", "url": "/api/data/pokemon-species/18/" },
      "location_area_encounters": "/api/data/pokemon/18/encounters",
      "types": [
        { "slot": 1, "type": { "name": "normal", "url": "/api/data/type/1/" } },
        { "slot": 2, "type": { "name": "flying", "url": "/api/data/type/3/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 83, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 80, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 75, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 70, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 70, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 101, "effort": 3, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "iron-claw", "url": "/api/data/move/2/" },
          "version_group_details": [
            {
              "level_learned_at": 22,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/18.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/18.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    26,
    'voltlynx',
    '{
      "id": 26,
      "name": "voltlynx",
      "height": 11,
      "weight": 340,
      "is_default": true,
      "species": { "name": "voltlynx", "url": "/api/data/pokemon-species/26/" },
      "location_area_encounters": "/api/data/pokemon/26/encounters",
      "types": [
        { "slot": 1, "type": { "name": "electric", "url": "/api/data/type/13/" } },
        { "slot": 2, "type": { "name": "steel", "url": "/api/data/type/9/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 75, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 95, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 80, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 105, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 75, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 110, "effort": 2, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "spark-jolt", "url": "/api/data/move/1/" },
          "version_group_details": [
            {
              "level_learned_at": 1,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        },
        {
          "move": { "name": "iron-claw", "url": "/api/data/move/2/" },
          "version_group_details": [
            {
              "level_learned_at": 24,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/26.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/26.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    34,
    'terraknight',
    '{
      "id": 34,
      "name": "terraknight",
      "height": 14,
      "weight": 620,
      "is_default": true,
      "species": { "name": "terraknight", "url": "/api/data/pokemon-species/34/" },
      "location_area_encounters": "/api/data/pokemon/34/encounters",
      "types": [
        { "slot": 1, "type": { "name": "ground", "url": "/api/data/type/5/" } },
        { "slot": 2, "type": { "name": "poison", "url": "/api/data/type/4/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "blaze-spirit", "url": "/api/data/ability/3/" } }
      ],
      "stats": [
        { "base_stat": 81, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 102, "effort": 3, "stat": { "name": "attack" } },
        { "base_stat": 77, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 85, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 75, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 85, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "iron-claw", "url": "/api/data/move/2/" },
          "version_group_details": [
            {
              "level_learned_at": 28,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/34.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/34.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    154,
    'frosthorn',
    '{
      "id": 154,
      "name": "frosthorn",
      "height": 18,
      "weight": 1005,
      "is_default": true,
      "species": { "name": "frosthorn", "url": "/api/data/pokemon-species/154/" },
      "location_area_encounters": "/api/data/pokemon/154/encounters",
      "types": [
        { "slot": 1, "type": { "name": "ice", "url": "/api/data/type/15/" } },
        { "slot": 2, "type": { "name": "electric", "url": "/api/data/type/13/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 85, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 82, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 100, "effort": 1, "stat": { "name": "defense" } },
        { "base_stat": 95, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 100, "effort": 2, "stat": { "name": "special-defense" } },
        { "base_stat": 80, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "spark-jolt", "url": "/api/data/move/1/" },
          "version_group_details": [
            {
              "level_learned_at": 30,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/154.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/154.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    10001,
    'sparkit-alola',
    '{
      "id": 10001,
      "name": "sparkit-alola",
      "height": 4,
      "weight": 62,
      "is_default": false,
      "species": { "name": "sparkit", "url": "/api/data/pokemon-species/1/" },
      "location_area_encounters": "/api/data/pokemon/10001/encounters",
      "types": [
        { "slot": 1, "type": { "name": "electric", "url": "/api/data/type/13/" } },
        { "slot": 2, "type": { "name": "ice", "url": "/api/data/type/15/" } }
      ],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "static-coat", "url": "/api/data/ability/1/" } }
      ],
      "stats": [
        { "base_stat": 45, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 50, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 45, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 75, "effort": 1, "stat": { "name": "special-attack" } },
        { "base_stat": 55, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 80, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "spark-jolt", "url": "/api/data/move/1/" },
          "version_group_details": [
            {
              "level_learned_at": 12,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": null,
        "other": {
          "official-artwork": { "front_default": null }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  );

-- 10. Sub-recursos (encounters vinculados aos Pokémon experimentais)
INSERT INTO subresources (resource, parent_id, subresource, payload) VALUES
  (
    'pokemon',
    1,
    'encounters',
    '[
      {
        "location_area": {
          "name": "test-meadow-area",
          "url": "/api/data/location-area/1/"
        },
        "version_details": [
          {
            "max_chance": 25,
            "version": { "name": "scarlet", "url": "/api/data/version/40/" },
            "encounter_details": [
              {
                "chance": 25,
                "min_level": 5,
                "max_level": 8,
                "method": { "name": "walk", "url": "/api/data/encounter-method/1/" },
                "condition_values": []
              }
            ]
          }
        ]
      }
    ]'::jsonb
  ),
  ('pokemon', 3, 'encounters', '[]'::jsonb),
  ('pokemon', 6, 'encounters', '[]'::jsonb),
  (
    'pokemon',
    9,
    'encounters',
    '[
      {
        "location_area": {
          "name": "test-meadow-area",
          "url": "/api/data/location-area/1/"
        },
        "version_details": [
          {
            "max_chance": 15,
            "version": { "name": "violet", "url": "/api/data/version/41/" },
            "encounter_details": [
              {
                "chance": 15,
                "min_level": 6,
                "max_level": 9,
                "method": { "name": "surf", "url": "/api/data/encounter-method/5/" },
                "condition_values": []
              }
            ]
          }
        ]
      }
    ]'::jsonb
  ),
  ('pokemon', 18, 'encounters', '[]'::jsonb),
  ('pokemon', 26, 'encounters', '[]'::jsonb),
  ('pokemon', 34, 'encounters', '[]'::jsonb),
  ('pokemon', 154, 'encounters', '[]'::jsonb),
  ('pokemon', 10001, 'encounters', '[]'::jsonb);

-- 11. Metadados consistentes com a carga experimental
-- Total entries: 3 + 1 + 2 + 2 + 1 + 5 + 1 + 3 + 1 + 9 + 8 + 18 + 1 = 55
INSERT INTO sync_metadata (key, value) VALUES
  ('schema_version', '2'),
  ('dataset', 'fake-test-seed'),
  ('compression', 'jsonb-lz4'),
  ('language_filter', 'en'),
  ('synced_at', to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  ('resource_count', '14'),
  ('record_count', '55'),
  ('subresource_count', '9'),
  ('pokemon_slug_count', '9');

COMMIT;
