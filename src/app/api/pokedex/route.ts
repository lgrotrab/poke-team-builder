import { NextRequest, NextResponse } from "next/server";
import { getServerPokedexPage } from "@/services/pokemon-server";
import { POKEMON_TYPES, type GenerationId, type PokemonTypeName } from "@/types/pokemon";

const VALID_TYPE_SET = new Set<string>(POKEMON_TYPES);

function parseGenerationParam(value: string | null): GenerationId | null {
  if (!value) {
    return null;
  }
  const parsed = Number(value);
  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= 9) {
    return parsed as GenerationId;
  }
  return null;
}

function parseTypeParam(value: string | null): PokemonTypeName | null {
  if (!value) {
    return null;
  }
  const normalized = value.toLowerCase();
  return VALID_TYPE_SET.has(normalized) ? (normalized as PokemonTypeName) : null;
}

export async function GET(request: NextRequest) {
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
