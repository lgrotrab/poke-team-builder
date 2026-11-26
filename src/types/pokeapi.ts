export interface NamedAPIResource {
  name: string;
  url: string;
}

export interface NamedAPIResourceList {
  count: number;
  next: string | null;
  previous: string | null;
  results: NamedAPIResource[];
}

export interface RawPokemonTypeSlot {
  slot: number;
  type: NamedAPIResource;
}

export interface RawPokemonPastType {
  generation: NamedAPIResource;
  types: RawPokemonTypeSlot[];
}

export interface RawPokemonAbilitySlot {
  ability: NamedAPIResource | null;
  is_hidden: boolean;
  slot: number;
}

export interface RawPokemonPastAbility {
  generation: NamedAPIResource;
  abilities: RawPokemonAbilitySlot[];
}

export interface RawPokemonStat {
  base_stat: number;
  effort: number;
  stat: NamedAPIResource;
}

export interface RawPokemonMoveVersionDetail {
  level_learned_at: number;
  move_learn_method: NamedAPIResource;
  version_group: NamedAPIResource;
}

export interface RawPokemonMove {
  move: NamedAPIResource;
  version_group_details: RawPokemonMoveVersionDetail[];
}

export interface RawPokemonSprites {
  front_default: string | null;
  other?: {
    "official-artwork"?: {
      front_default: string | null;
    };
    home?: {
      front_default: string | null;
    };
  };
}

export interface RawPokemonResponse {
  id: number;
  name: string;
  height: number;
  weight: number;
  is_default: boolean;
  species: NamedAPIResource;
  sprites: RawPokemonSprites;
  stats: RawPokemonStat[];
  types: RawPokemonTypeSlot[];
  abilities: RawPokemonAbilitySlot[];
  moves: RawPokemonMove[];
  past_types?: RawPokemonPastType[];
  past_abilities?: RawPokemonPastAbility[];
}

export interface RawPokemonSpeciesVariety {
  is_default: boolean;
  pokemon: NamedAPIResource;
}

export interface RawPokemonSpeciesResponse {
  id: number;
  name: string;
  is_legendary: boolean;
  is_mythical: boolean;
  generation: NamedAPIResource;
  evolution_chain: { url: string } | null;
  varieties: RawPokemonSpeciesVariety[];
}

export interface RawEvolutionDetail {
  min_level: number | null;
  trigger: NamedAPIResource | null;
  item: NamedAPIResource | null;
  held_item: NamedAPIResource | null;
  known_move: NamedAPIResource | null;
  known_move_type: NamedAPIResource | null;
  location: NamedAPIResource | null;
  min_happiness: number | null;
  min_affection: number | null;
  time_of_day: string;
  needs_overworld_rain: boolean;
  turn_upside_down: boolean;
}

export interface RawEvolutionChainLink {
  is_baby: boolean;
  species: NamedAPIResource;
  evolution_details: RawEvolutionDetail[];
  evolves_to: RawEvolutionChainLink[];
}

export interface RawEvolutionChainResponse {
  id: number;
  chain: RawEvolutionChainLink;
}

export interface RawLocationAreaEncounter {
  location_area: NamedAPIResource;
  version_details: Array<{
    max_chance: number;
    version: NamedAPIResource;
  }>;
}

export interface RawGenerationResponse {
  id: number;
  name: string;
  main_region: NamedAPIResource;
  pokemon_species: NamedAPIResource[];
  version_groups: NamedAPIResource[];
}

export interface RawVersionGroupResponse {
  id: number;
  name: string;
  generation: NamedAPIResource;
  pokedexes: NamedAPIResource[];
}

export interface RawPokedexResponse {
  id: number;
  name: string;
  pokemon_entries: Array<{
    entry_number: number;
    pokemon_species: NamedAPIResource;
  }>;
}

export interface RawTypeResponse {
  id: number;
  name: string;
  pokemon: Array<{
    slot: number;
    pokemon: NamedAPIResource;
  }>;
}
