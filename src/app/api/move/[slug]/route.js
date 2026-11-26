import { NextResponse } from "next/server";
import { PokeApiError } from "@/services/pokeapi-client";
import { getServerMoveDetail } from "@/services/pokemon-server";

const SLUG_PATTERN = /^[a-z0-9-]+$/;

// Endpoint que entrega os detalhes completos de um golpe (poder, precisão, PP, alvo e efeito)
export async function GET(_request, context) {
  const { slug } = await context.params;
  const normalizedSlug = slug.trim().toLowerCase();

  if (!normalizedSlug || normalizedSlug.length > 64 || !SLUG_PATTERN.test(normalizedSlug)) {
    return NextResponse.json({ error: "Identificador de move inválido." }, { status: 400 });
  }

  try {
    const detail = await getServerMoveDetail(normalizedSlug);
    return NextResponse.json(detail, {
      headers: {
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (error) {
    if (error instanceof PokeApiError && error.status === 404) {
      return NextResponse.json({ error: "Move não encontrado na PokéAPI." }, { status: 404 });
    }

    const message =
      error instanceof Error ? error.message : "Não foi possível carregar os detalhes deste move.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
