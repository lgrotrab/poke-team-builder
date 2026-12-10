import {
  MAX_NATIONAL_DEX_ID,
  REGIONAL_FORM_METADATA,
  getGenerationForDexId,
  getGenerationForVersionGroup,
  parseGenerationSlug,
} from "@/lib/generations";
import { POKEMON_TYPES, resolveMoveCategoryForGeneration } from "@/lib/type-chart";

// Alguns golpes clássicos mudaram de tipo entre gerações antigas e as atuais
const HISTORICAL_MOVE_TYPES = {
  bite: { upToGen: 1, type: "normal" },
  gust: { upToGen: 1, type: "normal" },
  "karate-chop": { upToGen: 1, type: "normal" },
  "sand-attack": { upToGen: 1, type: "normal" },
  charm: { upToGen: 5, type: "normal" },
  moonlight: { upToGen: 5, type: "normal" },
  "sweet-kiss": { upToGen: 5, type: "normal" },
};

function resolveMoveTypeForGeneration(moveSlug, modernType, generation) {
  const historical = HISTORICAL_MOVE_TYPES[moveSlug];
  if (historical && generation <= historical.upToGen) {
    return historical.type;
  }
  return modernType;
}

const VALID_TYPE_SET = new Set(POKEMON_TYPES);
const ID_FROM_URL_REGEX = /\/(\d+)\/?$/;
const REGIONAL_SUFFIX_REGEX = /-(alola|galar|hisui|paldea)(?:-(.+))?$/;

// Formas especiais de batalha ou puramente cosméticas que não devem entrar na lista principal
const EXCLUDED_REGIONAL_VARIANTS = new Set([
  "pikachu-alola-cap",
  "raticate-totem-alola",
  "marowak-totem",
  "darmanitan-galar-zen",
]);

// Formas regionais jogáveis de Paldea na PokéAPI (incluindo as 3 variações do Tauros)
const PALDEA_ALLOWED_VARIANTS = new Set([
  "wooper-paldea",
  "tauros-paldea-combat-breed",
  "tauros-paldea-blaze-breed",
  "tauros-paldea-aqua-breed",
]);

const SPECIAL_SPECIES_SLUG_TO_DEX_ID = {
  darmanitan: 555,
  basculin: 550,
};

// Nomes oficiais com pontuação ou acento que não ficam corretos apenas trocando hífen por espaço
const SPECIAL_DISPLAY_NAMES = {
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

// Extrai o número final de um endereço da PokéAPI (ex.: ".../pokemon/25/" -> 25)
export function extractIdFromUrl(url) {
  const match = ID_FROM_URL_REGEX.exec(url);
  return match ? Number(match[1]) : 0;
}

export function getOfficialArtworkUrl(pokemonId) {
  if (!Number.isInteger(pokemonId) || pokemonId <= 0) {
    return null;
  }
  return `/sprites/official-artwork/${pokemonId}.webp`;
}

export function getFallbackSpriteUrl(pokemonId) {
  if (!Number.isInteger(pokemonId) || pokemonId <= 0) {
    return null;
  }
  return `/sprites/front-default/${pokemonId}.webp`;
}

// Identifica se o identificador pertence a uma forma regional jogável (Alola, Galar, Hisui ou Paldea)
export function detectRegionalForm(slug) {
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

  const region = match[1];
  const trailing = match[2];

  if (!trailing) {
    return region;
  }

  // O Darmanitan de Galar usa "-galar-standard" como sua forma normal na PokéAPI
  if (slug === "darmanitan-galar-standard") {
    return "galar";
  }

  return null;
}

// Transforma identificadores como "solar-beam" em "Solar Beam"
export function toTitleCaseSlug(slug) {
  if (SPECIAL_DISPLAY_NAMES[slug]) {
    return SPECIAL_DISPLAY_NAMES[slug];
  }

  return slug
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

// Monta o nome exibido nos cards, deixando a região entre parênteses (ex.: "Vulpix (Alola)")
export function formatPokemonDisplayName(slug, regionalForm) {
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

export function resolveSpeciesSlugFromFormSlug(slug, regionalForm) {
  if (!regionalForm) {
    return slug;
  }
  const match = REGIONAL_SUFFIX_REGEX.exec(slug);
  return match ? slug.slice(0, match.index) : slug;
}

// Monta o catálogo completo (Gen 1 a 9 + formas regionais) e ordena pela Pokédex Nacional,
// colocando cada forma regional logo depois da sua versão original
export function buildCatalogEntries(rawList) {
  const baseSlugToDexId = new Map();
  const baseEntries = [];
  const regionalRawEntries = [];

  for (const item of rawList) {
    const id = extractIdFromUrl(item.url);
    if (id <= 0) {
      continue;
    }

    if (id <= MAX_NATIONAL_DEX_ID) {
      const slug = item.name;
      baseSlugToDexId.set(slug, id);

      // Também guarda o nome curto antes do hífen para relacionar formas como "darmanitan-standard"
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

  const regionalEntries = [];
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

function mapTypeSlots(slots) {
  return slots
    .toSorted((a, b) => a.slot - b.slot)
    .map((entry) => entry.type.name)
    .filter((name) => VALID_TYPE_SET.has(name));
}

function mapAbilitySlots(slots) {
  const mapped = [];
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

// Lê os 6 atributos base vindos da PokéAPI e já calcula a soma total (BST)
export function mapRawStats(rawStats) {
  const stats = {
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

// Transforma a resposta completa da PokéAPI no resumo enxuto exibido nos cards
export function mapRawPokemonToSummary(raw, catalogEntry) {
  const regionalForm = catalogEntry?.regionalForm ?? detectRegionalForm(raw.name);
  const nationalDexNumber =
    catalogEntry?.nationalDexNumber ?? extractIdFromUrl(raw.species.url) ?? raw.id;
  const introducedGeneration =
    catalogEntry?.introducedGeneration ??
    (regionalForm
      ? REGIONAL_FORM_METADATA[regionalForm].introducedGeneration
      : getGenerationForDexId(nationalDexNumber));

  const { stats, bst } = mapRawStats(raw.stats);
  // Usa apenas os caminhos de sprites realmente disponíveis no banco local (null quando fora do catálogo)
  const spriteUrl =
    raw.sprites?.other?.["official-artwork"]?.front_default ??
    raw.sprites?.other?.home?.front_default ??
    raw.sprites?.front_default ??
    null;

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
    fallbackSpriteUrl: raw.sprites?.front_default ?? null,
  };
}

export function mapRawAbilities(raw) {
  return mapAbilitySlots(raw.abilities);
}

// Organiza todos os golpes aprendidos ligando cada jogo à sua geração, tipo e categoria (físico/especial)
export function mapRawMoves(raw, moveMetadataIndex) {
  const moveEntries = [];

  for (const moveRecord of raw.moves) {
    const moveSlug = moveRecord.move.name;
    const moveName = toTitleCaseSlug(moveSlug);
    const meta = moveMetadataIndex?.get(moveSlug);

    for (const detail of moveRecord.version_group_details) {
      const generation = getGenerationForVersionGroup(detail.version_group.name);
      if (!generation) {
        continue;
      }

      moveEntries.push({
        name: moveName,
        slug: moveSlug,
        type: meta?.type ?? null,
        damageClass: meta?.damageClass ?? null,
        learnMethod: detail.move_learn_method.name,
        levelLearnedAt: detail.level_learned_at,
        versionGroup: detail.version_group.name,
        generation,
      });
    }
  }

  return moveEntries;
}

// Resume em um rótulo curto como acontece a evolução (nível, pedra, troca, amizade etc.)
function formatEvolutionCondition(details) {
  const detail = details[0];
  if (!detail) {
    return null;
  }

  const parts = [];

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

// Percorre a árvore de evoluções da espécie (inclusive ramificações como a do Eevee)
export function mapRawEvolutionChain(link) {
  const speciesId = extractIdFromUrl(link.species.url);
  const hasCatalogSprite = speciesId > 0 && speciesId <= MAX_NATIONAL_DEX_ID;

  return {
    speciesId,
    speciesSlug: link.species.name,
    displayName: toTitleCaseSlug(link.species.name),
    spriteUrl: hasCatalogSprite ? getOfficialArtworkUrl(speciesId) : null,
    fallbackSpriteUrl: hasCatalogSprite ? getFallbackSpriteUrl(speciesId) : null,
    conditionLabel: formatEvolutionCondition(link.evolution_details),
    evolvesTo: link.evolves_to.map((child) => mapRawEvolutionChain(child)),
  };
}

// Agrupa os locais de captura e junta todas as versões de jogo onde o Pokémon aparece ali
export function mapRawEncounters(rawEncounters) {
  const grouped = new Map();

  for (const encounter of rawEncounters) {
    const areaSlug = encounter.location_area.name;
    let bucket = grouped.get(areaSlug);

    if (!bucket) {
      bucket = {
        areaSlug,
        areaName: toTitleCaseSlug(areaSlug.replace(/-area$/, "")),
        versions: new Set(),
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

// Separa apenas a forma padrão e as formas regionais jogáveis para o seletor do modal
export function extractRegionalFormOptions(species) {
  const options = [];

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

// Verifica apenas se a espécie possui alguma forma Mega Evolução ou Gigantamax para exibir o selo
export function detectSpecialFormFlags(species) {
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

// Reconstrói como eram a tipagem, as abilities e os golpes do Pokémon em cada geração
// usando os históricos nativos da PokéAPI (sem textos de história nem imagens extras)
export function buildGenerationGameplayDiffs(raw, introducedGeneration, allMoves) {
  const currentTypes = mapTypeSlots(raw.types);
  const currentAbilities = mapAbilitySlots(raw.abilities);

  const pastTypesSorted = (raw.past_types ?? [])
    .map((entry) => ({
      upToGeneration: parseGenerationSlug(entry.generation.name),
      types: mapTypeSlots(entry.types),
    }))
    .filter((entry) => entry.upToGeneration !== null)
    .toSorted((a, b) => a.upToGeneration - b.upToGeneration);

  const pastAbilitiesSorted = (raw.past_abilities ?? [])
    .map((entry) => ({
      upToGeneration: parseGenerationSlug(entry.generation.name),
      rawSlots: entry.abilities,
    }))
    .filter((entry) => entry.upToGeneration !== null)
    .toSorted((a, b) => a.upToGeneration - b.upToGeneration);

  // Agrupa os golpes por geração sem repetir o mesmo golpe pelo mesmo método de aprendizado
  const movesByGen = new Map();
  for (const move of allMoves) {
    let genBucket = movesByGen.get(move.generation);
    if (!genBucket) {
      genBucket = new Map();
      movesByGen.set(move.generation, genBucket);
    }
    const dedupKey = `${move.slug}:${move.learnMethod}`;
    const existing = genBucket.get(dedupKey);
    if (!existing || (move.levelLearnedAt > 0 && move.levelLearnedAt < existing.levelLearnedAt)) {
      genBucket.set(dedupKey, move);
    }
  }

  const diffs = [];

  for (let gen = introducedGeneration; gen <= 9; gen += 1) {
    // Descobre qual era a tipagem válida naquela geração
    let types = currentTypes;
    for (const pastType of pastTypesSorted) {
      if (gen <= pastType.upToGeneration) {
        types = pastType.types;
        break;
      }
    }

    // Descobre quais abilities existiam naquela geração (abilities só surgiram na Geração 3)
    let abilities = [];
    if (gen >= 3) {
      const slotMap = new Map();
      for (const ability of currentAbilities) {
        slotMap.set(ability.slot, ability);
      }

      // Aplica as trocas antigas de ability da geração mais recente para a mais antiga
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

      // Hidden Abilities só foram introduzidas a partir da Geração 5
      abilities = Array.from(slotMap.entries())
        .toSorted((a, b) => a[0] - b[0])
        .map(([, ability]) => ability)
        .filter((ability) => {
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
      ? Array.from(genMovesMap.values())
          .map((move) => {
            // Ajusta tipo histórico e categoria fixa por tipo nas Gerações 1 a 3
            const typeInGen = resolveMoveTypeForGeneration(move.slug, move.type, gen);
            const damageClassInGen = resolveMoveCategoryForGeneration(
              typeInGen,
              move.damageClass,
              gen,
            );
            return {
              ...move,
              type: typeInGen,
              damageClass: damageClassInGen,
            };
          })
          .toSorted((a, b) => {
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

// Limpa quebras de linha e espaços extras vindos dos textos da PokéAPI
function normalizePokeApiText(text) {
  if (!text) {
    return null;
  }
  const cleaned = text
    .replace(/[\f\n\r]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  return cleaned.length > 0 ? cleaned : null;
}

// Substitui o marcador "$effect_chance" pelo número real de chance de efeito do golpe
function formatMoveEffectText(text, effectChance) {
  const cleaned = normalizePokeApiText(text);
  if (!cleaned) {
    return null;
  }
  if (effectChance === null || effectChance === undefined) {
    return cleaned;
  }
  return cleaned.replace(/\$effect_chance/g, String(effectChance));
}

// Busca o nome oficial em inglês na lista de idiomas da PokéAPI
function pickEnglishName(names, fallbackSlug) {
  const match = (names ?? []).find((entry) => entry.language?.name === "en");
  return match?.name ?? toTitleCaseSlug(fallbackSlug);
}

// Pega a descrição de jogo em inglês mais recente (priorizando gerações mais novas)
function pickLatestEnglishFlavorText(entries) {
  let bestText = null;
  let bestGen = -1;

  for (const entry of entries ?? []) {
    if (entry.language?.name !== "en") {
      continue;
    }
    const text = normalizePokeApiText(entry.flavor_text);
    if (!text) {
      continue;
    }
    const gen = getGenerationForVersionGroup(entry.version_group?.name) ?? 0;
    if (gen >= bestGen) {
      bestGen = gen;
      bestText = text;
    }
  }

  return bestText;
}

// Transforma a resposta de /move/{slug} nos detalhes exibidos ao clicar em um golpe
export function mapRawMoveDetail(raw) {
  const effectChance = typeof raw.effect_chance === "number" ? raw.effect_chance : null;
  const englishEffect = (raw.effect_entries ?? []).find((entry) => entry.language?.name === "en");
  const rawType = raw.type?.name ?? null;
  const type = rawType && VALID_TYPE_SET.has(rawType) ? rawType : null;
  const damageClass = raw.damage_class?.name ?? null;

  const statChanges = (raw.stat_changes ?? [])
    .filter((entry) => entry?.stat?.name && typeof entry.change === "number" && entry.change !== 0)
    .map((entry) => ({
      stat: entry.stat.name,
      change: entry.change,
    }));

  const rawMeta = raw.meta ?? null;
  const meta = rawMeta
    ? {
        ailment:
          rawMeta.ailment?.name && rawMeta.ailment.name !== "none" ? rawMeta.ailment.name : null,
        ailmentChance: rawMeta.ailment_chance ?? 0,
        flinchChance: rawMeta.flinch_chance ?? 0,
        critRate: rawMeta.crit_rate ?? 0,
        drain: rawMeta.drain ?? 0,
        healing: rawMeta.healing ?? 0,
        minHits: rawMeta.min_hits ?? null,
        maxHits: rawMeta.max_hits ?? null,
        minTurns: rawMeta.min_turns ?? null,
        maxTurns: rawMeta.max_turns ?? null,
        statChance: rawMeta.stat_chance ?? 0,
      }
    : null;

  return {
    id: raw.id,
    slug: raw.name,
    name: pickEnglishName(raw.names, raw.name),
    type,
    damageClass,
    power: typeof raw.power === "number" ? raw.power : null,
    accuracy: typeof raw.accuracy === "number" ? raw.accuracy : null,
    pp: typeof raw.pp === "number" ? raw.pp : null,
    priority: typeof raw.priority === "number" ? raw.priority : 0,
    effectChance,
    target: raw.target?.name ?? null,
    introducedGeneration: parseGenerationSlug(raw.generation?.name),
    shortEffect: formatMoveEffectText(englishEffect?.short_effect, effectChance),
    effect: formatMoveEffectText(englishEffect?.effect, effectChance),
    flavorText: pickLatestEnglishFlavorText(raw.flavor_text_entries),
    statChanges,
    meta,
  };
}

// Transforma a resposta de /ability/{slug} nos detalhes exibidos ao clicar em uma habilidade
export function mapRawAbilityDetail(raw) {
  const englishEffect = (raw.effect_entries ?? []).find((entry) => entry.language?.name === "en");

  const effectChanges = (raw.effect_changes ?? [])
    .map((change) => {
      const enEntry = (change.effect_entries ?? []).find((entry) => entry.language?.name === "en");
      const text = normalizePokeApiText(enEntry?.effect);
      if (!text) {
        return null;
      }
      const versionGroupSlug = change.version_group?.name ?? "";
      return {
        versionGroup: toTitleCaseSlug(versionGroupSlug),
        generation: getGenerationForVersionGroup(versionGroupSlug),
        effect: text,
      };
    })
    .filter(Boolean);

  return {
    id: raw.id,
    slug: raw.name,
    name: pickEnglishName(raw.names, raw.name),
    introducedGeneration: parseGenerationSlug(raw.generation?.name),
    isMainSeries: raw.is_main_series ?? true,
    shortEffect: normalizePokeApiText(englishEffect?.short_effect),
    effect: normalizePokeApiText(englishEffect?.effect),
    flavorText: pickLatestEnglishFlavorText(raw.flavor_text_entries),
    effectChanges,
    pokemonCount: Array.isArray(raw.pokemon) ? raw.pokemon.length : 0,
  };
}
