import { cache } from "react";
import { cacheLife } from "next/cache";
import {
  getPokemonCatalog,
  getPokemonDetail,
  getPokemonSummary,
  queryPokedex,
} from "@/services/pokemon-service";

// Funções usadas no servidor para guardar respostas prontas entre visitas e evitar
// repetir a mesma consulta durante o carregamento de uma página.
// Os parâmetros são valores simples (texto, número, booleano) para o cache acertar sempre.
async function loadCachedCatalog() {
  "use cache";
  cacheLife("days");
  return getPokemonCatalog();
}

export const getServerPokemonCatalog = cache(loadCachedCatalog);

async function loadCachedPokemonSummary(slug) {
  "use cache";
  cacheLife("days");
  return getPokemonSummary(slug);
}

export const getServerPokemonSummary = cache(loadCachedPokemonSummary);

async function loadCachedPokemonDetail(slug) {
  "use cache";
  cacheLife("hours");
  return getPokemonDetail(slug);
}

export const getServerPokemonDetail = cache(loadCachedPokemonDetail);

async function loadCachedPokedexPage(
  page,
  pageSize,
  search,
  type,
  generation,
  onlyNewInGeneration = false,
) {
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
