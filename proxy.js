import { NextResponse } from "next/server";
import { isValidPokemonSlug } from "@/lib/pokemon-routes";

const POKEAPI_BASE_URL = "https://pokeapi.co/api/v2";
const CATALOG_TTL_MS = 1000 * 60 * 60 * 24; // 24 horas
const SLUG_EXISTENCE_TTL_MS = 1000 * 60 * 60 * 6; // 6 horas
const MAX_SLUG_CACHE_ENTRIES = 500;
const CHECK_TIMEOUT_MS = 4_000;

let catalogSlugsPromise = null;
let catalogSlugsSet = null;
let catalogSlugsExpiresAt = 0;

const slugExistenceCache = new Map();

function rememberSlugExistence(slug, exists) {
  if (slugExistenceCache.size >= MAX_SLUG_CACHE_ENTRIES) {
    const oldestKey = slugExistenceCache.keys().next().value;
    if (oldestKey !== undefined) {
      slugExistenceCache.delete(oldestKey);
    }
  }
  slugExistenceCache.set(slug, {
    exists,
    expiresAt: Date.now() + SLUG_EXISTENCE_TTL_MS,
  });
}

function getCachedSlugExistence(slug) {
  const cached = slugExistenceCache.get(slug);
  if (!cached) {
    return null;
  }
  if (Date.now() > cached.expiresAt) {
    slugExistenceCache.delete(slug);
    return null;
  }
  return cached.exists;
}

// Carrega uma vez o índice de slugs oficiais da PokéAPI para validar URLs conhecidas em O(1)
async function getKnownCatalogSlugs() {
  if (catalogSlugsSet && Date.now() < catalogSlugsExpiresAt) {
    return catalogSlugsSet;
  }

  if (!catalogSlugsPromise) {
    catalogSlugsPromise = fetch(`${POKEAPI_BASE_URL}/pokemon?limit=2000&offset=0`, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => {
        if (!Array.isArray(payload?.results)) {
          return null;
        }
        const slugs = new Set(payload.results.map((item) => item.name));
        catalogSlugsSet = slugs;
        catalogSlugsExpiresAt = Date.now() + CATALOG_TTL_MS;
        return slugs;
      })
      .catch(() => null)
      .finally(() => {
        catalogSlugsPromise = null;
      });
  }

  return catalogSlugsPromise;
}

// Verifica rapidamente se o slug existe na PokéAPI antes de iniciar o streaming da página,
// garantindo status HTTP 404 real quando cacheComponents está ativo
async function checkPokemonExists(slug) {
  const cached = getCachedSlugExistence(slug);
  if (cached !== null) {
    return cached;
  }

  const catalog = await getKnownCatalogSlugs();
  if (catalog?.has(slug)) {
    rememberSlugExistence(slug, true);
    return true;
  }

  try {
    let response = await fetch(`${POKEAPI_BASE_URL}/pokemon/${encodeURIComponent(slug)}`, {
      method: "HEAD",
      signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
    });

    if (response.status === 405) {
      response = await fetch(`${POKEAPI_BASE_URL}/pokemon/${encodeURIComponent(slug)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
    }

    if (response.status === 404) {
      rememberSlugExistence(slug, false);
      return false;
    }

    if (response.ok) {
      rememberSlugExistence(slug, true);
      return true;
    }

    // Em falhas temporárias (5xx/429), deixa a rota seguir para exibir o estado recuperável
    return null;
  } catch {
    return null;
  }
}

export async function proxy(request) {
  const segments = request.nextUrl.pathname.split("/").filter(Boolean);
  if (segments.length !== 2 || segments[0] !== "pokemon") {
    return NextResponse.next();
  }

  let slug;
  try {
    slug = decodeURIComponent(segments[1]);
  } catch {
    return NextResponse.rewrite(new URL("/pokemon-nao-encontrado", request.url));
  }

  if (!isValidPokemonSlug(slug)) {
    return NextResponse.rewrite(new URL("/pokemon-nao-encontrado", request.url));
  }

  const exists = await checkPokemonExists(slug);
  if (exists === false) {
    return NextResponse.rewrite(new URL("/pokemon-nao-encontrado", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/pokemon/:slug"],
};
