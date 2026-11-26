import { cache } from "react";
import { cacheLife } from "next/cache";
import {
  getPokemonCatalog,
  getPokemonDetail,
  getPokemonSummary,
  queryPokedex,
} from "@/services/pokemon-service";
import type {
  GenerationId,
  PaginatedPokemonResult,
  PokemonCatalogEntry,
  PokemonDetail,
  PokemonSummary,
  PokemonTypeName,
} from "@/types/pokemon";

/**
 * Server-side cached Pokédex helpers combining Next.js Cache Components ("use cache")
 * for cross-request persistence with React.cache() for per-request deduplication.
 * All arguments are primitives to maximize React.cache() Object.is cache hits.
 */
async function loadCachedCatalog(): Promise<PokemonCatalogEntry[]> {
  "use cache";
  cacheLife("days");
  return getPokemonCatalog();
}

export const getServerPokemonCatalog = cache(loadCachedCatalog);

async function loadCachedPokemonSummary(slug: string): Promise<PokemonSummary> {
  "use cache";
  cacheLife("days");
  return getPokemonSummary(slug);
}

export const getServerPokemonSummary = cache(loadCachedPokemonSummary);

async function loadCachedPokemonDetail(slug: string): Promise<PokemonDetail> {
  "use cache";
  cacheLife("hours");
  return getPokemonDetail(slug);
}

export const getServerPokemonDetail = cache(loadCachedPokemonDetail);

async function loadCachedPokedexPage(
  page: number,
  pageSize: number,
  search: string,
  type: PokemonTypeName | null,
  generation: GenerationId | null,
  onlyNewInGeneration = false,
): Promise<PaginatedPokemonResult> {
  "use cache";
  cacheLife("hours");
  return queryPokedex({
    page,
    pageSize,
    search,
    type,
    generation,
    onlyNewInGeneration,
  });
}

export const getServerPokedexPage = cache(loadCachedPokedexPage);
