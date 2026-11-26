import { NextResponse } from "next/server";
import { POKEMON_TYPES } from "@/lib/type-chart";
import { getServerPokedexPage } from "@/services/pokemon-server";

const VALID_TYPE_SET = new Set(POKEMON_TYPES);

// Valida se o número da geração recebido na URL está entre 1 e 9
function parseGenerationParam(value) {
  if (!value) {
    return null;
  }
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 9 ? parsed : null;
}

// Confere se o tipo enviado na URL faz parte dos 18 tipos oficiais
function parseTypeParam(value) {
  if (!value) {
    return null;
  }
  const normalized = value.toLowerCase();
  return VALID_TYPE_SET.has(normalized) ? normalized : null;
}

// Endpoint que devolve uma página filtrada e paginada da Pokédex
export async function GET(request) {
  const { searchParams } = request.nextUrl;

  const pageParam = Number(searchParams.get("page") ?? "1");
  const pageSizeParam = Number(searchParams.get("pageSize") ?? "24");
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? Math.floor(pageParam) : 1;
  const pageSize =
    Number.isFinite(pageSizeParam) && pageSizeParam >= 1
      ? Math.min(Math.floor(pageSizeParam), 48)
      : 24;
  const search = (searchParams.get("search") ?? "").trim().slice(0, 64);
  const type = parseTypeParam(searchParams.get("type"));
  const generation = parseGenerationParam(searchParams.get("generation"));
  const onlyNewParam = searchParams.get("onlyNew");
  const onlyNewInGeneration =
    generation !== null && (onlyNewParam === "true" || onlyNewParam === "1");

  try {
    const result = await getServerPokedexPage(
      page,
      pageSize,
      search,
      type,
      generation,
      onlyNewInGeneration,
    );
    return NextResponse.json(result, {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Não foi possível carregar os dados da Pokédex no momento.";

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
