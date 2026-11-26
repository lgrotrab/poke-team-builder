"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, RefreshCw, SearchX } from "lucide-react";
import { usePokedexQuery } from "@/hooks/use-pokedex-query";
import { prefetchPokemonDetail } from "@/hooks/use-pokemon-detail";
import { PokedexFilters } from "@/components/pokedex/pokedex-filters";
import { PokedexGridSkeleton } from "@/components/pokedex/pokedex-grid-skeleton";
import { PokedexPagination } from "@/components/pokedex/pokedex-pagination";
import { PokemonCard } from "@/components/pokedex/pokemon-card";
import type { PaginatedPokemonResult, PokemonSummary } from "@/types/pokemon";

const PokemonDetailModal = dynamic(
  () =>
    import("@/components/pokedex/detail/pokemon-detail-modal").then(
      (mod) => mod.PokemonDetailModal,
    ),
  { ssr: false },
);

interface PokedexExplorerProps {
  initialData: PaginatedPokemonResult | null;
}

export function PokedexExplorer({ initialData }: PokedexExplorerProps) {
  const {
    data,
    isLoading,
    isSearching,
    error,
    searchInput,
    selectedType,
    selectedGeneration,
    onlyNewInGeneration,
    hasActiveFilters,
    onSearchChange,
    onTypeChange,
    onGenerationChange,
    onOnlyNewChange,
    onPageChange,
    onResetFilters,
    onRetry,
    prefetchPage,
  } = usePokedexQuery({ initialData, pageSize: 24 });

  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [selectedSummary, setSelectedSummary] = useState<PokemonSummary | null>(null);

  const handleSelectPokemon = useCallback((pokemon: PokemonSummary) => {
    setSelectedSummary(pokemon);
    setSelectedSlug(pokemon.slug);
  }, []);

  const handleSelectSlugInModal = useCallback((nextSlug: string) => {
    setSelectedSlug(nextSlug);
  }, []);

  const handleCloseModal = useCallback(() => {
    setSelectedSlug(null);
    setSelectedSummary(null);
  }, []);

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      {/* Intro Heading */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            Pokédex Nacional
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Explore Pokémon das Gerações 1 a 9 e formas regionais (Alola, Galar, Hisui e Paldea) com
            status base e detalhes completos em tempo real.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-xs sm:self-auto">
          <span
            className={`h-2.5 w-2.5 rounded-full ${isLoading || isSearching ? "animate-pulse bg-amber-400" : "bg-emerald-500"}`}
            aria-hidden="true"
          />
          <span>{isLoading || isSearching ? "Sincronizando dados..." : "Cache ativo"}</span>
        </div>
      </div>

      {/* Filters Panel */}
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

      {/* Error State */}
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

      {/* Initial Loading Skeleton */}
      {!error && isLoading && items.length === 0 ? <PokedexGridSkeleton count={12} /> : null}

      {/* Empty State */}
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

      {/* Pokémon Grid */}
      {items.length > 0 ? (
        <div
          className={`grid grid-cols-1 gap-4 transition-opacity duration-200 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 ${isLoading ? "opacity-60" : "opacity-100"}`}
        >
          {items.map((pokemon) => (
            <PokemonCard
              key={pokemon.slug}
              pokemon={pokemon}
              onSelect={handleSelectPokemon}
              onPrefetch={prefetchPokemonDetail}
            />
          ))}
        </div>
      ) : null}

      {/* Pagination Controls */}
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

      {/* Dynamically Loaded Detail Modal */}
      {selectedSlug ? (
        <PokemonDetailModal
          slug={selectedSlug}
          initialSummary={selectedSummary}
          onSelectSlug={handleSelectSlugInModal}
          onClose={handleCloseModal}
        />
      ) : null}
    </div>
  );
}
