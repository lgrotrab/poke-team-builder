import { NextResponse } from "next/server";
import { getServerPokemonSummary } from "@/services/pokemon-server";

const SLUG_PATTERN = /^[a-z0-9-]+$/;
const MAX_BATCH_SLUGS = 24;

// Busca de uma só vez os dados de vários Pokémon salvos no navegador para restaurar o time rápido
export async function GET(request) {
  const rawSlugs = request.nextUrl.searchParams.get("slugs") ?? "";
  const uniqueSlugs = Array.from(
    new Set(
      rawSlugs
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0 && s.length <= 64 && SLUG_PATTERN.test(s)),
    ),
  ).slice(0, MAX_BATCH_SLUGS);

  if (uniqueSlugs.length === 0) {
    return NextResponse.json({ items: {} });
  }

  try {
    const settled = await Promise.all(
      uniqueSlugs.map(async (slug) => {
        try {
          const summary = await getServerPokemonSummary(slug);
          return [slug, summary];
        } catch {
          return null;
        }
      }),
    );

    const items = {};
    for (const entry of settled) {
      if (entry) {
        items[entry[0]] = entry[1];
      }
    }

    return NextResponse.json(
      { items },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      },
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Falha ao restaurar os Pokémon salvos.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
