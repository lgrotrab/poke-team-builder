import { NextResponse } from "next/server";
import {
  LOCAL_API_BASE_PATH,
  LocalPokeApiError,
  queryLocalPokeApiBySegments,
} from "@/lib/pokeapi-db";

const SUCCESS_CACHE_CONTROL = "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800";
const NOT_FOUND_CACHE_CONTROL = "public, max-age=300, s-maxage=3600";

// Rota espelho local da PokéAPI: listagens paginadas, consultas por ID/slug e sub-recursos
export async function GET(request, context) {
  const { segments = [] } = await context.params;
  const decodedSegments = [];

  for (const rawSegment of segments) {
    try {
      decodedSegments.push(decodeURIComponent(rawSegment));
    } catch {
      return NextResponse.json(
        {
          error: "Segmento de URL inválido.",
          status: 400,
          path: request.nextUrl.pathname,
        },
        {
          status: 400,
          headers: { "Cache-Control": "no-store" },
        },
      );
    }
  }

  const requestPath =
    decodedSegments.length > 0
      ? `${LOCAL_API_BASE_PATH}/${decodedSegments.join("/")}`
      : LOCAL_API_BASE_PATH;

  try {
    const payload = await queryLocalPokeApiBySegments(
      decodedSegments,
      request.nextUrl.searchParams,
      {
        enforceMaxLimit: true,
      },
    );

    return NextResponse.json(payload, {
      headers: {
        "Cache-Control": SUCCESS_CACHE_CONTROL,
      },
    });
  } catch (error) {
    if (error instanceof LocalPokeApiError) {
      const cacheControl = error.status === 404 ? NOT_FOUND_CACHE_CONTROL : "no-store";
      return NextResponse.json(
        {
          error: error.message,
          status: error.status,
          path: error.path ?? requestPath,
        },
        {
          status: error.status,
          headers: { "Cache-Control": cacheControl },
        },
      );
    }

    const message =
      error instanceof Error
        ? error.message
        : "Erro interno ao consultar o banco local da PokéAPI.";
    return NextResponse.json(
      { error: message, status: 500, path: requestPath },
      {
        status: 500,
        headers: { "Cache-Control": "no-store" },
      },
    );
  }
}
