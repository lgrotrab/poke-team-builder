export const POKEMON_TYPES = [
  "normal",
  "fire",
  "water",
  "electric",
  "grass",
  "ice",
  "fighting",
  "poison",
  "ground",
  "flying",
  "psychic",
  "bug",
  "rock",
  "ghost",
  "dragon",
  "dark",
  "steel",
  "fairy",
] as const;

export type PokemonTypeName = (typeof POKEMON_TYPES)[number];

export type GenerationId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type RegionalFormKey = "alola" | "galar" | "hisui" | "paldea";

export interface PokemonStats {
  hp: number;
  attack: number;
  defense: number;
  specialAttack: number;
  specialDefense: number;
  speed: number;
}

export interface PokemonCatalogEntry {
  /** PokéAPI pokemon ID (1–1025 for base forms, 10001+ for regional forms). */
  id: number;
  /** National Pokédex species number (1–1025). */
  nationalDexNumber: number;
  /** PokéAPI resource slug, e.g. "bulbasaur" or "vulpix-alola". */
  slug: string;
  /** PokéAPI species slug, e.g. "vulpix". */
  speciesSlug: string;
  /** Human-readable English display name, e.g. "Vulpix (Alola)". */
  displayName: string;
  /** Regional form variant key, or null for standard forms. */
  regionalForm: RegionalFormKey | null;
  /** Generation in which this specific form was introduced (1–9). */
  introducedGeneration: GenerationId;
}

export interface PokemonSummary extends PokemonCatalogEntry {
  types: PokemonTypeName[];
  stats: PokemonStats;
  bst: number;
  spriteUrl: string;
  fallbackSpriteUrl: string | null;
}

export interface PokemonAbilityEntry {
  name: string;
  slug: string;
  isHidden: boolean;
  slot: number;
}

export interface PokemonMoveEntry {
  name: string;
  slug: string;
  learnMethod: string;
  levelLearnedAt: number;
  versionGroup: string;
  generation: GenerationId;
}

export interface EvolutionNode {
  speciesId: number;
  speciesSlug: string;
  displayName: string;
  spriteUrl: string;
  conditionLabel: string | null;
  evolvesTo: EvolutionNode[];
}

export interface EncounterLocation {
  areaName: string;
  areaSlug: string;
  versions: string[];
}

export interface GenerationGameplayDiff {
  generation: GenerationId;
  types: PokemonTypeName[];
  abilities: PokemonAbilityEntry[];
  moves: PokemonMoveEntry[];
}

export interface RegionalFormOption {
  id: number;
  slug: string;
  displayName: string;
  regionalForm: RegionalFormKey | null;
  isDefault: boolean;
}

export interface PokemonDetail extends PokemonSummary {
  heightDecimeters: number;
  weightHectograms: number;
  isLegendary: boolean;
  isMythical: boolean;
  isParadox: boolean;
  abilities: PokemonAbilityEntry[];
  moves: PokemonMoveEntry[];
  evolutionChain: EvolutionNode | null;
  encounters: EncounterLocation[];
  regionalForms: RegionalFormOption[];
  generationDifferences: GenerationGameplayDiff[];
  hasMegaEvolution: boolean;
  hasGigantamax: boolean;
}

export interface PokedexQueryParams {
  page: number;
  pageSize: number;
  search?: string;
  type?: PokemonTypeName | null;
  generation?: GenerationId | null;
  onlyNewInGeneration?: boolean;
}

export interface PaginatedPokemonResult {
  items: PokemonSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}
