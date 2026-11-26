"use client";

import { Filter, RotateCcw, Search, X } from "lucide-react";
import { GENERATIONS } from "@/lib/generations";
import { POKEMON_TYPE_STYLES } from "@/lib/pokemon-styles";
import { POKEMON_TYPES, type GenerationId, type PokemonTypeName } from "@/types/pokemon";

interface PokedexFiltersProps {
  searchInput: string;
  selectedType: PokemonTypeName | null;
  selectedGeneration: GenerationId | null;
  onlyNewInGeneration: boolean;
  totalResults: number | null;
  hasActiveFilters: boolean;
  isLoading: boolean;
  onSearchChange: (value: string) => void;
  onTypeChange: (type: PokemonTypeName | null) => void;
  onGenerationChange: (generation: GenerationId | null) => void;
  onOnlyNewChange: (onlyNew: boolean) => void;
  onResetFilters: () => void;
}

export function PokedexFilters({
  searchInput,
  selectedType,
  selectedGeneration,
  onlyNewInGeneration,
  totalResults,
  hasActiveFilters,
  isLoading,
  onSearchChange,
  onTypeChange,
  onGenerationChange,
  onOnlyNewChange,
  onResetFilters,
}: PokedexFiltersProps) {
  return (
    <section
      aria-label="Busca e filtros da Pokédex"
      className="overflow-hidden rounded-2xl border-2 border-zinc-300 bg-white shadow-sm"
    >
      {/* Classic Dark Pokedex Screen Bezel Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-900 px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
          <Filter className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          <span>Painel de Busca e Filtros</span>
        </div>

        <div className="flex items-center gap-3 text-xs">
          {totalResults !== null ? (
            <span className="font-mono text-zinc-300">
              {isLoading ? "Atualizando..." : `${totalResults.toLocaleString("pt-BR")} encontrados`}
            </span>
          ) : null}

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-red-400/50 bg-red-500/20 px-2.5 py-1 text-xs font-semibold text-red-200 transition-colors hover:bg-red-500/35 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>Limpar filtros</span>
            </button>
          ) : null}
        </div>
      </div>

      <div className="space-y-4 p-4 sm:p-5">
        {/* Search Input + Generation Select */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_20rem]">
          <div>
            <label
              htmlFor="pokedex-search"
              className="mb-1.5 block text-xs font-bold tracking-wide text-zinc-700 uppercase"
            >
              Buscar por nome ou número
            </label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                id="pokedex-search"
                type="search"
                value={searchInput}
                onChange={(event) => onSearchChange(event.target.value)}
                placeholder="Ex.: Pikachu, #0025, Vulpix Alola, Hisui..."
                className="w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 py-2.5 pr-10 pl-10 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[var(--pokedex-blue)] focus:bg-white focus:outline-none"
              />
              {searchInput.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="Limpar campo de busca"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-200 hover:text-zinc-700"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          </div>

          <div>
            <label
              htmlFor="pokedex-generation"
              className="mb-1.5 block text-xs font-bold tracking-wide text-zinc-700 uppercase"
            >
              {selectedGeneration !== null && onlyNewInGeneration
                ? "Geração (apenas novos da geração)"
                : "Geração (jogáveis na geração)"}
            </label>
            <select
              id="pokedex-generation"
              value={selectedGeneration ?? ""}
              onChange={(event) => {
                const raw = event.target.value;
                onGenerationChange(raw ? (Number(raw) as GenerationId) : null);
              }}
              className="w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm font-medium text-zinc-900 focus:border-[var(--pokedex-blue)] focus:bg-white focus:outline-none"
            >
              <option value="">Todas as gerações (Gen I – IX)</option>
              {GENERATIONS.map((gen) => (
                <option key={gen.id} value={gen.id}>
                  {gen.label}
                </option>
              ))}
            </select>

            <label
              className={
                selectedGeneration === null
                  ? "mt-2 flex cursor-not-allowed items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-400"
                  : "mt-2 flex cursor-pointer items-center gap-2 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50/40"
              }
            >
              <input
                type="checkbox"
                checked={selectedGeneration !== null && onlyNewInGeneration}
                disabled={selectedGeneration === null}
                onChange={(event) => onOnlyNewChange(event.target.checked)}
                className="h-3.5 w-3.5 rounded border-zinc-300 accent-[var(--pokedex-red)] disabled:cursor-not-allowed"
              />
              <span>
                Apenas Pokémon adicionados nesta geração
                {selectedGeneration === null ? " (selecione uma geração)" : ""}
              </span>
            </label>
          </div>
        </div>

        {/* Type Filter Pills */}
        <div>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold tracking-wide text-zinc-700 uppercase">
              Filtrar por tipagem
            </span>
            {selectedType ? (
              <button
                type="button"
                onClick={() => onTypeChange(null)}
                className="text-xs font-semibold text-[var(--pokedex-red)] hover:underline"
              >
                Mostrar todos os tipos
              </button>
            ) : null}
          </div>

          <div
            role="group"
            aria-label="Filtro de tipagem Pokémon"
            className="flex flex-wrap items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => onTypeChange(null)}
              aria-pressed={selectedType === null}
              className={
                selectedType === null
                  ? "rounded-full border-2 border-zinc-900 bg-zinc-900 px-3 py-1 text-xs font-bold text-white shadow-xs transition-colors"
                  : "rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition-colors hover:bg-zinc-100"
              }
            >
              Todos
            </button>

            {POKEMON_TYPES.map((type) => {
              const isSelected = selectedType === type;
              const style = POKEMON_TYPE_STYLES[type];

              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => onTypeChange(type)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? `rounded-full border-2 px-3 py-1 text-xs font-bold uppercase shadow-sm ring-2 ring-zinc-900/20 transition-all ${style.badgeClass}`
                      : `rounded-full border bg-white px-3 py-1 text-xs font-semibold uppercase transition-colors ${style.pillInactiveClass}`
                  }
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
