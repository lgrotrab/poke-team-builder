import { NextResponse } from "next/server";
import pokemonSlugs from "@/data/pokemon-slugs.json";
import { isValidPokemonSlug } from "@/lib/pokemon-routes";

// Índice leve carregado em memória para validar /pokemon/:slug em O(1) sem abrir o SQLite no proxy
const KNOWN_POKEMON_SLUGS = new Set(pokemonSlugs);

export function proxy(request) {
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

  if (!isValidPokemonSlug(slug) || !KNOWN_POKEMON_SLUGS.has(slug)) {
    return NextResponse.rewrite(new URL("/pokemon-nao-encontrado", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/pokemon/:slug"],
};
