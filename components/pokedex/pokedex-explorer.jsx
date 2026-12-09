"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, RefreshCw, SearchX } from "lucide-react";
import { buildPokemonDetailHref } from "@/lib/pokemon-routes";
import { usePokedexQuery } from "@/lib/use-pokedex-query";
import { prefetchPokemonDetail } from "@/lib/use-pokemon-details";
import { PokedexFilters } from "@/components/pokedex/pokedex-filters";
import { PokedexGridSkeleton } from "@/components/pokedex/pokedex-grid-skeleton";
import { PokedexPagination } from "@/components/pokedex/pokedex-pagination";
import { PokemonCard } from "@/components/pokedex/pokemon-card";

// Isola a leitura de useSearchParams dentro de Suspense para preservar o HTML estático pré-renderizado da Home
function PokedexUrlSync({ onSyncFromUrl }) {
  const searchParams = useSearchParams();
  const rawQueryString = searchParams.toString();

  useEffect(() => {
    onSyncFromUrl(rawQueryString);
  }, [onSyncFromUrl, rawQueryString]);

  return null;
}

// Tela principal da Pokédex: junta os filtros, a grade de cards com navegação por URL e a paginação
export function PokedexExplorer({ initialData }) {
  const {
    data,
    isLoading,
    error,
    searchInput,
    selectedType,
    selectedGeneration,
    onlyNewInGeneration,
    currentHref,
    hasActiveFilters,
    syncFromUrl,
    onSearchChange,
    onTypeChange,
    onGenerationChange,
    onOnlyNewChange,
    onPageChange,
    onResetFilters,
    onRetry,
    prefetchPage,
  } = usePokedexQuery({ initialData, pageSize: 24 });

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <Suspense fallback={null}>
        <PokedexUrlSync onSyncFromUrl={syncFromUrl} />
      </Suspense>

      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
          Pokédex Nacional
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Explore Pokémon das Gerações 1 a 9 e formas regionais (Alola, Galar, Hisui e Paldea) com
          status base e detalhes completos em tempo real.
        </p>
      </div>

      <PokedexFilters
        searchInput={searchInput}
        selectedType={selectedType}
        selectedGeneration={selectedGeneration}
        onlyNewInGeneration={onlyNewInGeneration}
        totalResults={data?.total ?? null}
        hasActiveFilters={hasActiveFilters}
        isLoading={isLoading}
        onSearchChange={onSearchChange}
        onTypeChange={onTypeChange}
        onGenerationChange={onGenerationChange}
        onOnlyNewChange={onOnlyNewChange}
        onResetFilters={onResetFilters}
      />

      {error ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-red-900">Erro ao carregar a Pokédex</h2>
            <p className="mt-1 text-sm text-red-700">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--pokedex-red-dark)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : null}

      {!error && isLoading && items.length === 0 ? <PokedexGridSkeleton count={12} /> : null}

      {!error && !isLoading && items.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-zinc-300 bg-white p-12 text-center">
          <SearchX className="h-10 w-10 text-zinc-400" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-zinc-900">Nenhum Pokémon encontrado</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Tente ajustar o nome buscado ou remover os filtros de tipagem e geração.
            </p>
          </div>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-xl bg-zinc-900 px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-zinc-700"
            >
              Limpar todos os filtros
            </button>
          ) : null}
        </div>
      ) : null}

      {items.length > 0 ? (
        <div
          className={`grid grid-cols-1 gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${isLoading ? "opacity-60" : "opacity-100"}`}
        >
          {items.map((pokemon, index) => (
            <PokemonCard
              key={pokemon.slug}
              pokemon={pokemon}
              href={buildPokemonDetailHref(pokemon.slug, {
                generation: selectedGeneration,
                from: currentHref,
              })}
              eagerImage={index < 4}
              highPriorityImage={index === 0}
              onPrefetch={prefetchPokemonDetail}
            />
          ))}
        </div>
      ) : null}

      {data ? (
        <PokedexPagination
          page={data.page}
          totalPages={data.totalPages}
          totalItems={data.total}
          pageSize={data.pageSize}
          isLoading={isLoading}
          onPageChange={onPageChange}
          onPrefetchPage={prefetchPage}
        />
      ) : null}
    </div>
  );
}
