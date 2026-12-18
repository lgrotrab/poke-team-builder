import { NextResponse } from "next/server";
import { hasLocalResourceSlug } from "@/lib/pokeapi-db";
import { isValidPokemonSlug } from "@/lib/pokemon-routes";

// Valida formato e existência do slug de /pokemon/:slug no PostgreSQL antes do streaming PPR,
// garantindo resposta HTTP 404 real para Pokémon inexistentes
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

  try {
    const exists = await hasLocalResourceSlug("pokemon", slug);
    if (!exists) {
      return NextResponse.rewrite(new URL("/pokemon-nao-encontrado", request.url));
    }
  } catch {
    // Em falha temporária de conexão, delega para a página exibir o estado de erro amigável
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/pokemon/:slug"],
};
