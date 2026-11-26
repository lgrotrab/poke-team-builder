import {
  MAX_NATIONAL_DEX_ID,
  REGIONAL_FORM_METADATA,
  getGenerationForDexId,
  getGenerationForVersionGroup,
  parseGenerationSlug,
} from "@/lib/generations";
import type {
  RawEvolutionChainLink,
  RawEvolutionDetail,
  RawLocationAreaEncounter,
  RawPokemonAbilitySlot,
  RawPokemonResponse,
  RawPokemonSpeciesResponse,
  RawPokemonTypeSlot,
} from "@/types/pokeapi";
import {
  POKEMON_TYPES,
  type EncounterLocation,
  type EvolutionNode,
  type GenerationGameplayDiff,
  type GenerationId,
  type PokemonAbilityEntry,
  type PokemonCatalogEntry,
  type PokemonMoveEntry,
  type PokemonStats,
  type PokemonSummary,
  type PokemonTypeName,
  type RegionalFormKey,
  type RegionalFormOption,
} from "@/types/pokemon";

const VALID_TYPE_SET = new Set<string>(POKEMON_TYPES);
const ID_FROM_URL_REGEX = /\/(\d+)\/?$/;
const REGIONAL_SUFFIX_REGEX = /-(alola|galar|hisui|paldea)(?:-(.+))?$/;

const EXCLUDED_REGIONAL_VARIANTS = new Set<string>([
  "pikachu-alola-cap",
  "raticate-totem-alola",
  "marowak-totem",
  "darmanitan-galar-zen",
]);

const PALDEA_ALLOWED_VARIANTS = new Set<string>([
  "wooper-paldea",
  "tauros-paldea-combat-breed",
  "tauros-paldea-blaze-breed",
  "tauros-paldea-aqua-breed",
]);

const SPECIAL_SPECIES_SLUG_TO_DEX_ID: Record<string, number> = {
  darmanitan: 555,
  basculin: 550,
};

const SPECIAL_DISPLAY_NAMES: Record<string, string> = {
  "nidoran-f": "Nidoran♀",
  "nidoran-m": "Nidoran♂",
  farfetchd: "Farfetch'd",
  sirfetchd: "Sirfetch'd",
  "mr-mime": "Mr. Mime",
  "mr-rime": "Mr. Rime",
  "mime-jr": "Mime Jr.",
  "ho-oh": "Ho-Oh",
  "porygon-z": "Porygon-Z",
  "type-null": "Type: Null",
  "jangmo-o": "Jangmo-o",
  "hakamo-o": "Hakamo-o",
  "kommo-o": "Kommo-o",
  "wo-chien": "Wo-Chien",
  "chien-pao": "Chien-Pao",
  "ting-lu": "Ting-Lu",
  "chi-yu": "Chi-Yu",
  flabebe: "Flabébé",
};

export function extractIdFromUrl(url: string): number {
  const match = ID_FROM_URL_REGEX.exec(url);
  return match ? Number(match[1]) : 0;
}

export function getOfficialArtworkUrl(pokemonId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${pokemonId}.png`;
}

export function getFallbackSpriteUrl(pokemonId: number): string {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemonId}.png`;
}

export function detectRegionalForm(slug: string): RegionalFormKey | null {
  if (EXCLUDED_REGIONAL_VARIANTS.has(slug)) {
    return null;
  }

  if (slug.includes("-totem") || slug.includes("-cap") || slug.includes("-gmax")) {
    return null;
  }

  if (slug.includes("-paldea")) {
    return PALDEA_ALLOWED_VARIANTS.has(slug) ? "paldea" : null;
  }

  const match = REGIONAL_SUFFIX_REGEX.exec(slug);
  if (!match) {
    return null;
  }

  const region = match[1] as RegionalFormKey;
  const trailing = match[2];

  if (!trailing) {
    return region;
  }

  // Galarian Darmanitan's playable base form in PokéAPI is "darmanitan-galar-standard"
  if (slug === "darmanitan-galar-standard") {
    return "galar";
  }

  return null;
}

export function isMainSeriesCatalogForm(id: number, slug: string): boolean {
  if (id >= 1 && id <= MAX_NATIONAL_DEX_ID) {
    return true;
  }
  return detectRegionalForm(slug) !== null;
}

export function toTitleCaseSlug(slug: string): string {
  if (SPECIAL_DISPLAY_NAMES[slug]) {
    return SPECIAL_DISPLAY_NAMES[slug];
  }

  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatPokemonDisplayName(
  slug: string,
  regionalForm: RegionalFormKey | null,
): string {
  if (!regionalForm) {
    return toTitleCaseSlug(slug);
  }

  const match = REGIONAL_SUFFIX_REGEX.exec(slug);
  if (!match) {
    return toTitleCaseSlug(slug);
  }

  const baseSlug = slug.slice(0, match.index);
  const trailing = match[2];
  const baseName = toTitleCaseSlug(baseSlug);
  const regionLabel = REGIONAL_FORM_METADATA[regionalForm].label;

  if (trailing && trailing !== "standard") {
    return `${baseName} (${regionLabel} - ${toTitleCaseSlug(trailing)})`;
  }

  return `${baseName} (${regionLabel})`;
}

export function resolveSpeciesSlugFromFormSlug(
  slug: string,
  regionalForm: RegionalFormKey | null,
): string {
  if (!regionalForm) {
    return slug;
  }
  const match = REGIONAL_SUFFIX_REGEX.exec(slug);
  return match ? slug.slice(0, match.index) : slug;
}

export function buildCatalogEntries(
  rawList: Array<{ name: string; url: string }>,
): PokemonCatalogEntry[] {
  const baseSlugToDexId = new Map<string, number>();
  const baseEntries: PokemonCatalogEntry[] = [];
  const regionalRawEntries: Array<{ id: number; slug: string; regionalForm: RegionalFormKey }> = [];

  for (const item of rawList) {
    const id = extractIdFromUrl(item.url);
    if (id <= 0) {
      continue;
    }

    if (id <= MAX_NATIONAL_DEX_ID) {
      const slug = item.name;
      baseSlugToDexId.set(slug, id);

      // Register base prefix for multi-form species like "darmanitan-standard" -> "darmanitan"
      const dashIndex = slug.indexOf("-");
      if (dashIndex > 0) {
        const prefix = slug.slice(0, dashIndex);
        if (!baseSlugToDexId.has(prefix)) {
          baseSlugToDexId.set(prefix, id);
        }
      }

      baseEntries.push({
        id,
        nationalDexNumber: id,
        slug,
        speciesSlug: slug,
        displayName: formatPokemonDisplayName(slug, null),
        regionalForm: null,
        introducedGeneration: getGenerationForDexId(id),
      });
      continue;
    }

    const regionalForm = detectRegionalForm(item.name);
    if (regionalForm) {
      regionalRawEntries.push({ id, slug: item.name, regionalForm });
    }
  }

  const regionalEntries: PokemonCatalogEntry[] = [];
  for (const item of regionalRawEntries) {
    const speciesSlug = resolveSpeciesSlugFromFormSlug(item.slug, item.regionalForm);
    const nationalDexNumber =
      baseSlugToDexId.get(speciesSlug) ?? SPECIAL_SPECIES_SLUG_TO_DEX_ID[speciesSlug];

    if (!nationalDexNumber) {
      continue;
    }

    regionalEntries.push({
      id: item.id,
      nationalDexNumber,
      slug: item.slug,
      speciesSlug,
      displayName: formatPokemonDisplayName(item.slug, item.regionalForm),
      regionalForm: item.regionalForm,
      introducedGeneration: REGIONAL_FORM_METADATA[item.regionalForm].introducedGeneration,
    });
  }

  return [...baseEntries, ...regionalEntries].toSorted((a, b) => {
    if (a.nationalDexNumber !== b.nationalDexNumber) {
      return a.nationalDexNumber - b.nationalDexNumber;
    }
    const aOrder = a.regionalForm ? REGIONAL_FORM_METADATA[a.regionalForm].sortOrder : 0;
    const bOrder = b.regionalForm ? REGIONAL_FORM_METADATA[b.regionalForm].sortOrder : 0;
    if (aOrder !== bOrder) {
      return aOrder - bOrder;
    }
    return a.id - b.id;
  });
}

function mapTypeSlots(slots: RawPokemonTypeSlot[]): PokemonTypeName[] {
  return slots
    .toSorted((a, b) => a.slot - b.slot)
    .map((entry) => entry.type.name)
    .filter((name): name is PokemonTypeName => VALID_TYPE_SET.has(name));
}

function mapAbilitySlots(slots: RawPokemonAbilitySlot[]): PokemonAbilityEntry[] {
  const mapped: PokemonAbilityEntry[] = [];
  for (const entry of slots.toSorted((a, b) => a.slot - b.slot)) {
    if (!entry.ability) {
      continue;
    }
    mapped.push({
      name: toTitleCaseSlug(entry.ability.name),
      slug: entry.ability.name,
      isHidden: entry.is_hidden,
      slot: entry.slot,
    });
  }
  return mapped;
}

export function mapRawStats(rawStats: RawPokemonResponse["stats"]): {
  stats: PokemonStats;
  bst: number;
} {
  const stats: PokemonStats = {
    hp: 0,
    attack: 0,
    defense: 0,
    specialAttack: 0,
    specialDefense: 0,
    speed: 0,
  };

  for (const entry of rawStats) {
    switch (entry.stat.name) {
      case "hp":
        stats.hp = entry.base_stat;
        break;
      case "attack":
        stats.attack = entry.base_stat;
        break;
      case "defense":
        stats.defense = entry.base_stat;
        break;
      case "special-attack":
        stats.specialAttack = entry.base_stat;
        break;
      case "special-defense":
        stats.specialDefense = entry.base_stat;
        break;
      case "speed":
        stats.speed = entry.base_stat;
        break;
    }
  }

  const bst =
    stats.hp +
    stats.attack +
    stats.defense +
    stats.specialAttack +
    stats.specialDefense +
    stats.speed;

  return { stats, bst };
}

export function mapRawPokemonToSummary(
  raw: RawPokemonResponse,
  catalogEntry?: PokemonCatalogEntry,
): PokemonSummary {
  const regionalForm = catalogEntry?.regionalForm ?? detectRegionalForm(raw.name);
  const nationalDexNumber =
    catalogEntry?.nationalDexNumber ?? extractIdFromUrl(raw.species.url) ?? raw.id;
  const introducedGeneration =
    catalogEntry?.introducedGeneration ??
    (regionalForm
      ? REGIONAL_FORM_METADATA[regionalForm].introducedGeneration
      : getGenerationForDexId(nationalDexNumber));

  const { stats, bst } = mapRawStats(raw.stats);
  const spriteUrl =
    raw.sprites.other?.["official-artwork"]?.front_default ??
    raw.sprites.other?.home?.front_default ??
    raw.sprites.front_default ??
    getOfficialArtworkUrl(raw.id);

  return {
    id: raw.id,
    nationalDexNumber,
    slug: raw.name,
    speciesSlug: raw.species.name,
    displayName: catalogEntry?.displayName ?? formatPokemonDisplayName(raw.name, regionalForm),
    regionalForm,
    introducedGeneration,
    types: mapTypeSlots(raw.types),
    stats,
    bst,
    spriteUrl,
    fallbackSpriteUrl: raw.sprites.front_default ?? getFallbackSpriteUrl(raw.id),
  };
}

export function mapRawAbilities(raw: RawPokemonResponse): PokemonAbilityEntry[] {
  return mapAbilitySlots(raw.abilities);
}

export function mapRawMoves(raw: RawPokemonResponse): PokemonMoveEntry[] {
  const moveEntries: PokemonMoveEntry[] = [];

  for (const moveRecord of raw.moves) {
    const moveSlug = moveRecord.move.name;
    const moveName = toTitleCaseSlug(moveSlug);

    for (const detail of moveRecord.version_group_details) {
      const generation = getGenerationForVersionGroup(detail.version_group.name);
      if (!generation) {
        continue;
      }

      moveEntries.push({
        name: moveName,
        slug: moveSlug,
        learnMethod: detail.move_learn_method.name,
        levelLearnedAt: detail.level_learned_at,
        versionGroup: detail.version_group.name,
        generation,
      });
    }
  }

  return moveEntries;
}

function formatEvolutionCondition(details: RawEvolutionDetail[]): string | null {
  const detail = details[0];
  if (!detail) {
    return null;
  }

  const parts: string[] = [];

  if (detail.min_level !== null) {
    parts.push(`Lv. ${detail.min_level}`);
  }
  if (detail.item) {
    parts.push(toTitleCaseSlug(detail.item.name));
  }
  if (detail.held_item) {
    parts.push(`Hold ${toTitleCaseSlug(detail.held_item.name)}`);
  }
  if (detail.min_happiness !== null) {
    parts.push("Friendship");
  }
  if (detail.min_affection !== null) {
    parts.push("Affection");
  }
  if (detail.known_move) {
    parts.push(`Know ${toTitleCaseSlug(detail.known_move.name)}`);
  }
  if (detail.known_move_type) {
    parts.push(`${toTitleCaseSlug(detail.known_move_type.name)} move`);
  }
  if (detail.time_of_day) {
    parts.push(toTitleCaseSlug(detail.time_of_day));
  }
  if (detail.location) {
    parts.push(toTitleCaseSlug(detail.location.name));
  }
  if (detail.needs_overworld_rain) {
    parts.push("Rain");
  }
  if (detail.turn_upside_down) {
    parts.push("Upside down");
  }

  if (parts.length > 0) {
    return parts.join(" • ");
  }

  if (detail.trigger?.name === "trade") {
    return "Trade";
  }

  return detail.trigger ? toTitleCaseSlug(detail.trigger.name) : null;
}

export function mapRawEvolutionChain(link: RawEvolutionChainLink): EvolutionNode {
  const speciesId = extractIdFromUrl(link.species.url);

  return {
    speciesId,
    speciesSlug: link.species.name,
    displayName: toTitleCaseSlug(link.species.name),
    spriteUrl: getOfficialArtworkUrl(speciesId),
    conditionLabel: formatEvolutionCondition(link.evolution_details),
    evolvesTo: link.evolves_to.map((child) => mapRawEvolutionChain(child)),
  };
}

export function mapRawEncounters(rawEncounters: RawLocationAreaEncounter[]): EncounterLocation[] {
  const grouped = new Map<string, { areaName: string; areaSlug: string; versions: Set<string> }>();

  for (const encounter of rawEncounters) {
    const areaSlug = encounter.location_area.name;
    let bucket = grouped.get(areaSlug);

    if (!bucket) {
      bucket = {
        areaSlug,
        areaName: toTitleCaseSlug(areaSlug.replace(/-area$/, "")),
        versions: new Set<string>(),
      };
      grouped.set(areaSlug, bucket);
    }

    for (const versionDetail of encounter.version_details) {
      bucket.versions.add(toTitleCaseSlug(versionDetail.version.name));
    }
  }

  return Array.from(grouped.values()).map((entry) => ({
    areaSlug: entry.areaSlug,
    areaName: entry.areaName,
    versions: Array.from(entry.versions),
  }));
}

export function extractRegionalFormOptions(
  species: RawPokemonSpeciesResponse,
): RegionalFormOption[] {
  const options: RegionalFormOption[] = [];

  for (const variety of species.varieties) {
    const slug = variety.pokemon.name;
    const id = extractIdFromUrl(variety.pokemon.url);
    const regionalForm = detectRegionalForm(slug);

    if (!variety.is_default && !regionalForm) {
      continue;
    }

    options.push({
      id,
      slug,
      displayName: formatPokemonDisplayName(slug, regionalForm),
      regionalForm,
      isDefault: variety.is_default,
    });
  }

  return options.toSorted((a, b) => {
    if (a.isDefault !== b.isDefault) {
      return a.isDefault ? -1 : 1;
    }
    const aOrder = a.regionalForm ? REGIONAL_FORM_METADATA[a.regionalForm].sortOrder : 0;
    const bOrder = b.regionalForm ? REGIONAL_FORM_METADATA[b.regionalForm].sortOrder : 0;
    return aOrder - bOrder;
  });
}

export function detectSpecialFormFlags(species: RawPokemonSpeciesResponse): {
  hasMegaEvolution: boolean;
  hasGigantamax: boolean;
} {
  let hasMegaEvolution = false;
  let hasGigantamax = false;

  for (const variety of species.varieties) {
    const slug = variety.pokemon.name;
    if (slug.includes("-mega")) {
      hasMegaEvolution = true;
    }
    if (slug.includes("-gmax")) {
      hasGigantamax = true;
    }
  }

  return { hasMegaEvolution, hasGigantamax };
}

/**
 * Reconstructs native gameplay differences per generation (types, abilities, moves)
 * directly from PokéAPI without sprites or lore text.
 */
export function buildGenerationGameplayDiffs(
  raw: RawPokemonResponse,
  introducedGeneration: GenerationId,
  allMoves: PokemonMoveEntry[],
): GenerationGameplayDiff[] {
  const currentTypes = mapTypeSlots(raw.types);
  const currentAbilities = mapAbilitySlots(raw.abilities);

  const pastTypesSorted = (raw.past_types ?? [])
    .map((entry) => ({
      upToGeneration: parseGenerationSlug(entry.generation.name),
      types: mapTypeSlots(entry.types),
    }))
    .filter(
      (entry): entry is { upToGeneration: GenerationId; types: PokemonTypeName[] } =>
        entry.upToGeneration !== null,
    )
    .toSorted((a, b) => a.upToGeneration - b.upToGeneration);

  const pastAbilitiesSorted = (raw.past_abilities ?? [])
    .map((entry) => ({
      upToGeneration: parseGenerationSlug(entry.generation.name),
      rawSlots: entry.abilities,
    }))
    .filter(
      (
        entry,
      ): entry is {
        upToGeneration: GenerationId;
        rawSlots: RawPokemonAbilitySlot[];
      } => entry.upToGeneration !== null,
    )
    .toSorted((a, b) => a.upToGeneration - b.upToGeneration);

  // Group and deduplicate moves per generation (keep one entry per move+method)
  const movesByGen = new Map<GenerationId, Map<string, PokemonMoveEntry>>();
  for (const move of allMoves) {
    let genBucket = movesByGen.get(move.generation);
    if (!genBucket) {
      genBucket = new Map<string, PokemonMoveEntry>();
      movesByGen.set(move.generation, genBucket);
    }
    const dedupKey = `${move.slug}:${move.learnMethod}`;
    const existing = genBucket.get(dedupKey);
    if (!existing || (move.levelLearnedAt > 0 && move.levelLearnedAt < existing.levelLearnedAt)) {
      genBucket.set(dedupKey, move);
    }
  }

  const diffs: GenerationGameplayDiff[] = [];

  for (let genNum = introducedGeneration; genNum <= 9; genNum += 1) {
    const gen = genNum as GenerationId;

    // Resolve types active in this generation
    let types = currentTypes;
    for (const pastType of pastTypesSorted) {
      if (gen <= pastType.upToGeneration) {
        types = pastType.types;
        break;
      }
    }

    // Resolve abilities active in this generation (abilities were introduced in Gen 3)
    let abilities: PokemonAbilityEntry[] = [];
    if (gen >= 3) {
      const slotMap = new Map<number, PokemonAbilityEntry | null>();
      for (const ability of currentAbilities) {
        slotMap.set(ability.slot, ability);
      }

      // Apply overrides from newest past_abilities down to oldest where gen <= upToGeneration
      for (let i = pastAbilitiesSorted.length - 1; i >= 0; i -= 1) {
        const past = pastAbilitiesSorted[i];
        if (gen <= past.upToGeneration) {
          for (const rawSlot of past.rawSlots) {
            if (!rawSlot.ability) {
              slotMap.set(rawSlot.slot, null);
            } else {
              slotMap.set(rawSlot.slot, {
                name: toTitleCaseSlug(rawSlot.ability.name),
                slug: rawSlot.ability.name,
                isHidden: rawSlot.is_hidden,
                slot: rawSlot.slot,
              });
            }
          }
        }
      }

      // Hidden abilities were introduced in Gen 5
      abilities = Array.from(slotMap.entries())
        .toSorted((a, b) => a[0] - b[0])
        .map(([, ability]) => ability)
        .filter((ability): ability is PokemonAbilityEntry => {
          if (!ability) {
            return false;
          }
          if (gen < 5 && ability.isHidden) {
            return false;
          }
          return true;
        });
    }

    const genMovesMap = movesByGen.get(gen);
    const moves = genMovesMap
      ? Array.from(genMovesMap.values()).toSorted((a, b) => {
          if (a.learnMethod !== b.learnMethod) {
            return a.learnMethod.localeCompare(b.learnMethod);
          }
          if (a.levelLearnedAt !== b.levelLearnedAt) {
            return a.levelLearnedAt - b.levelLearnedAt;
          }
          return a.name.localeCompare(b.name);
        })
      : [];

    diffs.push({
      generation: gen,
      types,
      abilities,
      moves,
    });
  }

  return diffs;
}
