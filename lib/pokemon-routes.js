import { POKEMON_TYPES } from "@/lib/type-chart";

const SLUG_PATTERN = /^[a-z0-9-]+$/;
const MAX_SLUG_LENGTH = 64;
const MAX_SEARCH_LENGTH = 64;

const VALID_TYPE_SET = new Set(POKEMON_TYPES);
export const POKEMON_DETAIL_TABS = ["overview", "moves", "encounters", "generations"];
const VALID_TAB_SET = new Set(POKEMON_DETAIL_TABS);

// Valida se o slug da URL segue o formato seguro aceito pela PokéAPI
export function isValidPokemonSlug(slug) {
  if (typeof slug !== "string") {
    return false;
  }
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

// Lê o primeiro valor de um parâmetro vindo de searchParams (objeto do servidor ou URLSearchParams)
function readParam(searchParams, key) {
  if (!searchParams) {
    return null;
  }
  if (typeof searchParams.get === "function") {
    return searchParams.get(key);
  }
  const value = searchParams[key];
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return typeof value === "string" ? value : null;
}

export function parsePokemonTab(value) {
  if (typeof value !== "string") {
    return "overview";
  }
  const normalized = value.trim().toLowerCase();
  return VALID_TAB_SET.has(normalized) ? normalized : "overview";
}

export function parseGenerationParam(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 9 ? parsed : null;
}

export function parseTypeParam(value) {
  if (typeof value !== "string" || value.trim().length === 0) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return VALID_TYPE_SET.has(normalized) ? normalized : null;
}

export function parsePageParam(value) {
  if (value === null || value === undefined || value === "") {
    return 1;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

export function parseOnlyNewParam(value, generation) {
  if (generation === null) {
    return false;
  }
  return value === "true" || value === "1";
}

export function parseSearchParam(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, MAX_SEARCH_LENGTH);
}

// Extrai e normaliza todos os filtros da Pokédex a partir da query string
export function parsePokedexSearchParams(searchParams) {
  const search = parseSearchParam(readParam(searchParams, "search"));
  const type = parseTypeParam(readParam(searchParams, "type"));
  const generation = parseGenerationParam(readParam(searchParams, "generation"));
  const onlyNewInGeneration = parseOnlyNewParam(readParam(searchParams, "onlyNew"), generation);
  const page = parsePageParam(readParam(searchParams, "page"));

  return {
    search,
    type,
    generation,
    onlyNewInGeneration,
    page,
  };
}

// Monta a query string limpa da Pokédex omitindo valores padrão (página 1, campos vazios)
export function buildPokedexQueryString({
  search = "",
  type = null,
  generation = null,
  onlyNewInGeneration = false,
  page = 1,
}) {
  const params = new URLSearchParams();
  const normalizedSearch = parseSearchParam(search);
  const validType = parseTypeParam(type);
  const validGeneration = parseGenerationParam(generation);
  const validPage = parsePageParam(page);

  if (normalizedSearch) {
    params.set("search", normalizedSearch);
  }
  if (validType) {
    params.set("type", validType);
  }
  if (validGeneration !== null) {
    params.set("generation", String(validGeneration));
    if (onlyNewInGeneration) {
      params.set("onlyNew", "true");
    }
  }
  if (validPage > 1) {
    params.set("page", String(validPage));
  }

  return params.toString();
}

export function buildPokedexHref(state) {
  const queryString = buildPokedexQueryString(state);
  return queryString ? `/?${queryString}` : "/";
}

// Garante que o link de retorno seja sempre uma rota interna segura (/ ou /team-builder),
// bloqueando open redirects e descartando parâmetros desconhecidos
export function sanitizeReturnHref(rawFrom) {
  if (typeof rawFrom !== "string" || rawFrom.length === 0) {
    return { href: "/", origin: "pokedex", hasExplicitOrigin: false };
  }

  const trimmed = rawFrom.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return { href: "/", origin: "pokedex", hasExplicitOrigin: false };
  }

  try {
    const parsed = new URL(trimmed, "http://localhost");
    if (parsed.origin !== "http://localhost") {
      return { href: "/", origin: "pokedex", hasExplicitOrigin: false };
    }

    if (parsed.pathname === "/team-builder") {
      return { href: "/team-builder", origin: "team-builder", hasExplicitOrigin: true };
    }

    if (parsed.pathname === "/") {
      const sanitizedState = parsePokedexSearchParams(parsed.searchParams);
      return {
        href: buildPokedexHref(sanitizedState),
        origin: "pokedex",
        hasExplicitOrigin: true,
      };
    }
  } catch {
    return { href: "/", origin: "pokedex", hasExplicitOrigin: false };
  }

  return { href: "/", origin: "pokedex", hasExplicitOrigin: false };
}

// Constrói a URL dedicada de detalhes do Pokémon mantendo aba, geração e contexto seguro de retorno
export function buildPokemonDetailHref(slug, options = {}) {
  const params = new URLSearchParams();
  const tab = parsePokemonTab(options.tab);
  const generation = parseGenerationParam(options.generation);
  const returnInfo = options.from ? sanitizeReturnHref(options.from) : null;

  if (tab !== "overview") {
    params.set("tab", tab);
  }
  if (generation !== null) {
    params.set("gen", String(generation));
  }
  if (returnInfo?.hasExplicitOrigin) {
    // Só serializa "from" quando agrega contexto além da home limpa (/team-builder ou /?filtros)
    if (returnInfo.origin === "team-builder" || returnInfo.href !== "/") {
      params.set("from", returnInfo.href);
    }
  }

  const queryString = params.toString();
  const basePath = `/pokemon/${encodeURIComponent(slug)}`;
  return queryString ? `${basePath}?${queryString}` : basePath;
}

// Extrai o contexto inicial da página /pokemon/[slug] a partir dos searchParams
export function parsePokemonDetailSearchParams(searchParams) {
  const tab = parsePokemonTab(readParam(searchParams, "tab"));
  const generation = parseGenerationParam(readParam(searchParams, "gen"));
  const returnInfo = sanitizeReturnHref(readParam(searchParams, "from"));

  return {
    tab,
    generation,
    returnHref: returnInfo.href,
    returnOrigin: returnInfo.origin,
    hasExplicitOrigin: returnInfo.hasExplicitOrigin,
  };
}
