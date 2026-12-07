// Último número da Pokédex Nacional considerado (até o final da Geração 9)
export const MAX_NATIONAL_DEX_ID = 1025;

// Dados fixos das 9 gerações principais: região, faixa de números e os 3 iniciais de cada uma
export const GENERATIONS = [
  {
    id: 1,
    romanNumeral: "I",
    label: "Geração I — Kanto",
    regionName: "Kanto",
    startDexId: 1,
    endDexId: 151,
    starterBaseSlugs: { grass: "bulbasaur", fire: "charmander", water: "squirtle" },
    starterFinalSlugs: { grass: "venusaur", fire: "charizard", water: "blastoise" },
  },
  {
    id: 2,
    romanNumeral: "II",
    label: "Geração II — Johto",
    regionName: "Johto",
    startDexId: 152,
    endDexId: 251,
    starterBaseSlugs: { grass: "chikorita", fire: "cyndaquil", water: "totodile" },
    starterFinalSlugs: { grass: "meganium", fire: "typhlosion", water: "feraligatr" },
  },
  {
    id: 3,
    romanNumeral: "III",
    label: "Geração III — Hoenn",
    regionName: "Hoenn",
    startDexId: 252,
    endDexId: 386,
    starterBaseSlugs: { grass: "treecko", fire: "torchic", water: "mudkip" },
    starterFinalSlugs: { grass: "sceptile", fire: "blaziken", water: "swampert" },
  },
  {
    id: 4,
    romanNumeral: "IV",
    label: "Geração IV — Sinnoh",
    regionName: "Sinnoh",
    startDexId: 387,
    endDexId: 493,
    starterBaseSlugs: { grass: "turtwig", fire: "chimchar", water: "piplup" },
    starterFinalSlugs: { grass: "torterra", fire: "infernape", water: "empoleon" },
  },
  {
    id: 5,
    romanNumeral: "V",
    label: "Geração V — Unova",
    regionName: "Unova",
    startDexId: 494,
    endDexId: 649,
    starterBaseSlugs: { grass: "snivy", fire: "tepig", water: "oshawott" },
    starterFinalSlugs: { grass: "serperior", fire: "emboar", water: "samurott" },
  },
  {
    id: 6,
    romanNumeral: "VI",
    label: "Geração VI — Kalos",
    regionName: "Kalos",
    startDexId: 650,
    endDexId: 721,
    starterBaseSlugs: { grass: "chespin", fire: "fennekin", water: "froakie" },
    starterFinalSlugs: { grass: "chesnaught", fire: "delphox", water: "greninja" },
  },
  {
    id: 7,
    romanNumeral: "VII",
    label: "Geração VII — Alola",
    regionName: "Alola",
    startDexId: 722,
    endDexId: 809,
    starterBaseSlugs: { grass: "rowlet", fire: "litten", water: "popplio" },
    starterFinalSlugs: { grass: "decidueye", fire: "incineroar", water: "primarina" },
  },
  {
    id: 8,
    romanNumeral: "VIII",
    label: "Geração VIII — Galar / Hisui",
    regionName: "Galar / Hisui",
    startDexId: 810,
    endDexId: 905,
    starterBaseSlugs: { grass: "grookey", fire: "scorbunny", water: "sobble" },
    starterFinalSlugs: { grass: "rillaboom", fire: "cinderace", water: "inteleon" },
  },
  {
    id: 9,
    romanNumeral: "IX",
    label: "Geração IX — Paldea",
    regionName: "Paldea",
    startDexId: 906,
    endDexId: 1025,
    starterBaseSlugs: { grass: "sprigatito", fire: "fuecoco", water: "quaxly" },
    starterFinalSlugs: { grass: "meowscarada", fire: "skeledirge", water: "quaquaval" },
  },
];

// Mapa rápido para encontrar os dados de uma geração pelo número (1 a 9)
export const GENERATION_BY_ID = new Map(GENERATIONS.map((gen) => [gen.id, gen]));

// Conjunto com o nome das 27 evoluções finais de iniciais (também identifica formas de Hisui)
export const STARTER_FINAL_SPECIES_SLUGS = new Set(
  GENERATIONS.flatMap((gen) => [
    gen.starterFinalSlugs.grass,
    gen.starterFinalSlugs.fire,
    gen.starterFinalSlugs.water,
  ]),
);

// Verifica se um Pokémon pertence à linha de iniciais de alguma geração
export function isStarterFinalPokemon(pokemon) {
  return (
    STARTER_FINAL_SPECIES_SLUGS.has(pokemon.speciesSlug) ||
    STARTER_FINAL_SPECIES_SLUGS.has(pokemon.slug)
  );
}

// Relaciona o nome da geração na PokéAPI ao número correspondente
export const GENERATION_SLUG_TO_ID = {
  "generation-i": 1,
  "generation-ii": 2,
  "generation-iii": 3,
  "generation-iv": 4,
  "generation-v": 5,
  "generation-vi": 6,
  "generation-vii": 7,
  "generation-viii": 8,
  "generation-ix": 9,
};

// Relaciona cada conjunto de jogos da PokéAPI à geração em que foi lançado
export const VERSION_GROUP_TO_GENERATION = {
  "red-blue": 1,
  yellow: 1,
  "gold-silver": 2,
  crystal: 2,
  "ruby-sapphire": 3,
  emerald: 3,
  "firered-leafgreen": 3,
  "diamond-pearl": 4,
  platinum: 4,
  "heartgold-soulsilver": 4,
  "black-white": 5,
  "black-2-white-2": 5,
  "x-y": 6,
  "omega-ruby-alpha-sapphire": 6,
  "sun-moon": 7,
  "ultra-sun-ultra-moon": 7,
  "lets-go-pikachu-lets-go-eevee": 7,
  "sword-shield": 8,
  "the-isle-of-armor": 8,
  "the-crown-tundra": 8,
  "brilliant-diamond-and-shining-pearl": 8,
  "legends-arceus": 8,
  "scarlet-violet": 9,
  "the-teal-mask": 9,
  "the-indigo-disk": 9,
};

// Informações das formas regionais: nome exibido, geração de estreia e ordem de exibição
export const REGIONAL_FORM_METADATA = {
  alola: { label: "Alola", introducedGeneration: 7, sortOrder: 1 },
  galar: { label: "Galar", introducedGeneration: 8, sortOrder: 2 },
  hisui: { label: "Hisui", introducedGeneration: 8, sortOrder: 3 },
  paldea: { label: "Paldea", introducedGeneration: 9, sortOrder: 4 },
};

// Números dos Pokémon Paradox da Geração 9, já que a PokéAPI não marca esses Pokémon como lendários
export const PARADOX_SPECIES_IDS = new Set([
  984, 985, 986, 987, 988, 989, 990, 991, 992, 993, 994, 995, 1005, 1006, 1007, 1008, 1009, 1010,
  1020, 1021, 1022, 1023,
]);

// Descobre em qual geração um Pokémon estreou a partir do número na Pokédex Nacional
export function getGenerationForDexId(dexId) {
  for (const gen of GENERATIONS) {
    if (dexId >= gen.startDexId && dexId <= gen.endDexId) {
      return gen.id;
    }
  }
  return 9;
}

export function parseGenerationSlug(slug) {
  return GENERATION_SLUG_TO_ID[slug] ?? null;
}

export function getGenerationForVersionGroup(versionGroup) {
  return VERSION_GROUP_TO_GENERATION[versionGroup] ?? null;
}

export function isParadoxSpecies(speciesId) {
  return PARADOX_SPECIES_IDS.has(speciesId);
}
