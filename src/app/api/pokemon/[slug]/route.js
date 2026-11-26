import { NextResponse } from "next/server";
import { PokeApiError } from "@/services/pokeapi-client";
import { getServerPokemonDetail } from "@/services/pokemon-server";

const SLUG_PATTERN = /^[a-z0-9-]+$/;

// Endpoint que entrega os detalhes completos de um Pokémon específico para o modal
export async function GET(_request, context) {
  const { slug } = await context.params;
  const normalizedSlug = slug.trim().toLowerCase();

  if (!normalizedSlug || normalizedSlug.length > 64 || !SLUG_PATTERN.test(normalizedSlug)) {
    return NextResponse.json({ error: "Identificador de Pokémon inválido." }, { status: 400 });
  }

  try {
    const detail = await getServerPokemonDetail(normalizedSlug);
    return NextResponse.json(detail, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    if (error instanceof PokeApiError && error.status === 404) {
      return NextResponse.json({ error: "Pokémon não encontrado na PokéAPI." }, { status: 404 });
    }

    const message =
      error instanceof Error
        ? error.message
        : "Não foi possível carregar os detalhes deste Pokémon.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
