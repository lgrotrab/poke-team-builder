import { cache } from "react";
import { cacheLife } from "next/cache";
import {
  getAbilityDetail,
  getMoveDetail,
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

// Versão do formato de detalhes; mudar este número invalida automaticamente caches antigos
const DETAIL_SCHEMA_VERSION = "v3";

async function loadCachedPokemonDetail(slug, schemaVersion = DETAIL_SCHEMA_VERSION) {
  "use cache";
  cacheLife("hours");
  void schemaVersion;
  return getPokemonDetail(slug);
}

export const getServerPokemonDetail = cache((slug) =>
  loadCachedPokemonDetail(slug, DETAIL_SCHEMA_VERSION),
);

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

async function loadCachedMoveDetail(slug) {
  "use cache";
  cacheLife("days");
  return getMoveDetail(slug);
}

export const getServerMoveDetail = cache(loadCachedMoveDetail);

async function loadCachedAbilityDetail(slug) {
  "use cache";
  cacheLife("days");
  return getAbilityDetail(slug);
}

export const getServerAbilityDetail = cache(loadCachedAbilityDetail);
