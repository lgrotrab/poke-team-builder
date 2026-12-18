-- Carga de dados falsos para testes no PostgreSQL 19
-- Cobre todas as tabelas e os casos de borda reais identificados no data/pokeapi.sqlite:
-- 1) Recurso singleton (meta)
-- 2) Coleções paginadas com slugs (pokemon, pokemon-species, type, move, ability, etc.)
-- 3) Recurso sem slug / slug NULL (evolution-chain)
-- 4) ID alto para forma regional (pokemon/10001)
-- 5) Slug duplicado no mesmo recurso para validar desempate pelo menor ID (item "test-berry")
-- 6) ID negativo (move-ailment/-1)
-- 7) Sub-recursos vinculados ao registro pai (pokemon/<id>/encounters)

BEGIN;

TRUNCATE TABLE subresources, entries, resources, sync_metadata RESTART IDENTITY CASCADE;

-- 1. Recursos (1 singleton + 10 coleções)
INSERT INTO resources (name, is_singleton, record_count, payload) VALUES
  (
    'meta',
    TRUE,
    0,
    '{
      "deploy_date": "1800000000",
      "hash": "fake000000000000000000000000000000000001",
      "tag": "fake-test-seed"
    }'::jsonb
  ),
  ('ability', FALSE, 3, NULL),
  ('evolution-chain', FALSE, 1, NULL),
  ('item', FALSE, 2, NULL),
  ('location-area', FALSE, 1, NULL),
  ('move', FALSE, 4, NULL),
  ('move-ailment', FALSE, 1, NULL),
  ('move-damage-class', FALSE, 3, NULL),
  ('pokemon', FALSE, 5, NULL),
  ('pokemon-species', FALSE, 4, NULL),
  ('type', FALSE, 5, NULL);

-- 2. Registros (entries)

-- Categorias de golpe (move-damage-class)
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
        { "name": "ember-dash", "url": "/api/data/move/4/" }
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

-- Tipos (type)
INSERT INTO entries (resource, id, slug, payload) VALUES
  (
    'type',
    9,
    'steel',
    '{
      "id": 9,
      "name": "steel",
      "moves": [{ "name": "iron-claw", "url": "/api/data/move/2/" }],
      "pokemon": [{ "slot": 2, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/2/" } }]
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
      "pokemon": [{ "slot": 1, "pokemon": { "name": "embercub", "url": "/api/data/pokemon/4/" } }]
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
      "pokemon": [{ "slot": 1, "pokemon": { "name": "aquapup", "url": "/api/data/pokemon/3/" } }]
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
        { "slot": 1, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/2/" } },
        { "slot": 1, "pokemon": { "name": "sparkit-frost", "url": "/api/data/pokemon/10001/" } }
      ]
    }'::jsonb
  ),
  (
    'type',
    15,
    'ice',
    '{
      "id": 15,
      "name": "ice",
      "moves": [],
      "pokemon": [{ "slot": 2, "pokemon": { "name": "sparkit-frost", "url": "/api/data/pokemon/10001/" } }]
    }'::jsonb
  );

-- Golpes fictícios (move)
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
          "version_group": { "name": "scarlet-violet", "url": "/api/data/version-group/25/" }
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
  );

-- Habilidades fictícias (ability)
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
          "version_group": { "name": "scarlet-violet", "url": "/api/data/version-group/25/" }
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

-- Área de captura fictícia (location-area)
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
  );

-- Caso de borda: ID negativo (move-ailment/-1)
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
  );

-- Caso de borda: slug duplicado no mesmo recurso (desempate esperado pelo menor ID = 100)
INSERT INTO entries (resource, id, slug, payload) VALUES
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
  );

-- Caso de borda: recurso sem slug (evolution-chain com slug NULL)
INSERT INTO entries (resource, id, slug, payload) VALUES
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
            "species": { "name": "voltlynx", "url": "/api/data/pokemon-species/2/" },
            "evolution_details": [{ "min_level": 24, "trigger": { "name": "level-up" } }],
            "evolves_to": []
          }
        ]
      }
    }'::jsonb
  );

-- Espécies fictícias (pokemon-species)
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
        { "is_default": false, "pokemon": { "name": "sparkit-frost", "url": "/api/data/pokemon/10001/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    2,
    'voltlynx',
    '{
      "id": 2,
      "name": "voltlynx",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": { "url": "/api/data/evolution-chain/1/" },
      "varieties": [
        { "is_default": true, "pokemon": { "name": "voltlynx", "url": "/api/data/pokemon/2/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    3,
    'aquapup',
    '{
      "id": 3,
      "name": "aquapup",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "aquapup", "url": "/api/data/pokemon/3/" } }
      ]
    }'::jsonb
  ),
  (
    'pokemon-species',
    4,
    'embercub',
    '{
      "id": 4,
      "name": "embercub",
      "is_legendary": false,
      "is_mythical": false,
      "evolution_chain": null,
      "varieties": [
        { "is_default": true, "pokemon": { "name": "embercub", "url": "/api/data/pokemon/4/" } }
      ]
    }'::jsonb
  );

-- Pokémon fictícios (inclui forma regional com ID alto 10001)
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
    2,
    'voltlynx',
    '{
      "id": 2,
      "name": "voltlynx",
      "height": 11,
      "weight": 340,
      "is_default": true,
      "species": { "name": "voltlynx", "url": "/api/data/pokemon-species/2/" },
      "location_area_encounters": "/api/data/pokemon/2/encounters",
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
    3,
    'aquapup',
    '{
      "id": 3,
      "name": "aquapup",
      "height": 5,
      "weight": 90,
      "is_default": true,
      "species": { "name": "aquapup", "url": "/api/data/pokemon-species/3/" },
      "location_area_encounters": "/api/data/pokemon/3/encounters",
      "types": [{ "slot": 1, "type": { "name": "water", "url": "/api/data/type/11/" } }],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "torrent-heart", "url": "/api/data/ability/2/" } }
      ],
      "stats": [
        { "base_stat": 60, "effort": 1, "stat": { "name": "hp" } },
        { "base_stat": 50, "effort": 0, "stat": { "name": "attack" } },
        { "base_stat": 55, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 70, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 60, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 55, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "aqua-burst", "url": "/api/data/move/3/" },
          "version_group_details": [
            {
              "level_learned_at": 10,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/7.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/7.webp" }
        }
      },
      "past_types": [],
      "past_abilities": [],
      "past_stats": []
    }'::jsonb
  ),
  (
    'pokemon',
    4,
    'embercub',
    '{
      "id": 4,
      "name": "embercub",
      "height": 6,
      "weight": 85,
      "is_default": true,
      "species": { "name": "embercub", "url": "/api/data/pokemon-species/4/" },
      "location_area_encounters": "/api/data/pokemon/4/encounters",
      "types": [{ "slot": 1, "type": { "name": "fire", "url": "/api/data/type/10/" } }],
      "abilities": [
        { "slot": 1, "is_hidden": false, "ability": { "name": "blaze-spirit", "url": "/api/data/ability/3/" } }
      ],
      "stats": [
        { "base_stat": 50, "effort": 0, "stat": { "name": "hp" } },
        { "base_stat": 75, "effort": 1, "stat": { "name": "attack" } },
        { "base_stat": 45, "effort": 0, "stat": { "name": "defense" } },
        { "base_stat": 60, "effort": 0, "stat": { "name": "special-attack" } },
        { "base_stat": 50, "effort": 0, "stat": { "name": "special-defense" } },
        { "base_stat": 70, "effort": 0, "stat": { "name": "speed" } }
      ],
      "moves": [
        {
          "move": { "name": "ember-dash", "url": "/api/data/move/4/" },
          "version_group_details": [
            {
              "level_learned_at": 8,
              "move_learn_method": { "name": "level-up" },
              "version_group": { "name": "scarlet-violet" }
            }
          ]
        }
      ],
      "sprites": {
        "front_default": "/sprites/front-default/4.webp",
        "other": {
          "official-artwork": { "front_default": "/sprites/official-artwork/4.webp" }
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
    'sparkit-frost',
    '{
      "id": 10001,
      "name": "sparkit-frost",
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

-- 3. Sub-recursos (encounters vinculados aos Pokémon fictícios)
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
  ('pokemon', 2, 'encounters', '[]'::jsonb),
  (
    'pokemon',
    3,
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
  ('pokemon', 4, 'encounters', '[]'::jsonb),
  ('pokemon', 10001, 'encounters', '[]'::jsonb);

-- 4. Metadados consistentes com a carga fictícia
INSERT INTO sync_metadata (key, value) VALUES
  ('schema_version', '2'),
  ('dataset', 'fake-test-seed'),
  ('compression', 'jsonb-lz4'),
  ('language_filter', 'en'),
  ('synced_at', to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  ('resource_count', '11'),
  ('record_count', '29'),
  ('subresource_count', '5'),
  ('pokemon_slug_count', '5');

COMMIT;
