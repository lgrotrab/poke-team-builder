import { NextResponse } from "next/server";
import { LOCAL_API_BASE_PATH, getLocalResourceDirectory } from "@/lib/pokeapi-db";

const SUCCESS_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";

// Retorna o índice raiz com todos os recursos locais disponíveis em /api/data/...
export async function GET() {
  try {
    const directory = await getLocalResourceDirectory();
    return NextResponse.json(directory, {
      headers: {
        "Cache-Control": SUCCESS_CACHE_CONTROL,
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Erro interno ao consultar o catálogo local.";
    return NextResponse.json(
      { error: message, status: 500, path: LOCAL_API_BASE_PATH },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
