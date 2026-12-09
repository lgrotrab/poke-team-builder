import { NextResponse } from "next/server";
import { getServerTeamBuilderCandidates } from "@/lib/team-builder-service";
import { POKEMON_TYPES } from "@/lib/type-chart";

const VALID_TYPE_SET = new Set(POKEMON_TYPES);

// Valida se a geração recebida na URL está entre 1 e 9 (padrão 9)
function parseGenerationParam(value) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 9 ? parsed : 9;
}

// Confere se o tipo enviado na URL faz parte dos 18 tipos oficiais
function parseTypeParam(value) {
  if (!value) {
    return null;
  }
  const normalized = value.trim().toLowerCase();
  return VALID_TYPE_SET.has(normalized) ? normalized : null;
}

function parseBooleanParam(value) {
  return value === "true" || value === "1";
}

// Endpoint que devolve os Pokémon elegíveis (formas finais) para o seletor manual de slots
export async function GET(request) {
  const { searchParams } = request.nextUrl;

  const generation = parseGenerationParam(searchParams.get("generation"));
  const onlyNewInGeneration = parseBooleanParam(searchParams.get("onlyNew"));
  const includeSpecial = parseBooleanParam(searchParams.get("includeSpecial"));
  const type = parseTypeParam(searchParams.get("type"));
  const search = (searchParams.get("search") ?? "").trim().slice(0, 64);

  const pageParam = Number(searchParams.get("page") ?? "1");
  const pageSizeParam = Number(searchParams.get("pageSize") ?? "18");
  const page = Number.isFinite(pageParam) && pageParam >= 1 ? Math.floor(pageParam) : 1;
  const pageSize =
    Number.isFinite(pageSizeParam) && pageSizeParam >= 1
      ? Math.min(Math.floor(pageSizeParam), 36)
      : 18;

  try {
    const result = await getServerTeamBuilderCandidates(
      generation,
      onlyNewInGeneration,
      includeSpecial,
      type,
      search,
      page,
      pageSize,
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
        : "Não foi possível carregar os Pokémon elegíveis no momento.";

    return NextResponse.json({ error: message }, { status: 502 });
  }
}
