"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SearchX,
  ShieldCheck,
  Swords,
  Wand2,
  X,
} from "lucide-react";
import { GENERATION_BY_ID } from "@/lib/generations";
import { LruCache } from "@/lib/lru-cache";
import { POKEMON_TYPE_STYLES, REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { POKEMON_TYPES, getAttackerProfile } from "@/lib/type-chart";
import { PokemonTypeBadge } from "@/components/pokemon-type-badge";

const PICKER_PAGE_SIZE = 18;
const SEARCH_DEBOUNCE_MS = 200;

// Guarda no navegador as últimas buscas do seletor manual para alternar filtros quase na hora
const PICKER_QUERY_CACHE = new LruCache({
  maxEntries: 60,
  defaultTtlMs: 1000 * 60 * 10, // 10 minutos
});

const CORE_ROLE_TYPES = new Set(["water", "fire", "grass"]);

const ROLE_LABELS = {
  water: "Núcleo Water",
  fire: "Núcleo Fire",
  grass: "Núcleo Grass",
  coverage: "Cobertura",
  random: "Aleatório",
};

const ATTACKER_BADGE = {
  physical: {
    label: "Físico",
    badgeClass: "bg-orange-100 text-orange-900 border-orange-300",
    icon: Swords,
  },
  special: {
    label: "Especial",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-300",
    icon: Wand2,
  },
  mixed: {
    label: "Misto",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-300",
    icon: ShieldCheck,
  },
};

function buildCandidatesUrl({ options, type, search, page }) {
  const qs = new URLSearchParams();
  qs.set("generation", String(options.generation));
  qs.set("page", String(page));
  qs.set("pageSize", String(PICKER_PAGE_SIZE));
  if (options.onlyNewInGeneration) {
    qs.set("onlyNew", "true");
  }
  if (options.includeSpecial) {
    qs.set("includeSpecial", "true");
  }
  if (type) {
    qs.set("type", type);
  }
  if (search) {
    qs.set("search", search);
  }
  return `/api/team-builder/candidates?${qs.toString()}`;
}

function PickerGridSkeleton() {
  return (
    <div
      aria-busy="true"
      aria-label="Carregando Pokémon elegíveis"
      className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3"
    >
      {Array.from({ length: 9 }, (_, index) => (
        <div
          key={index}
          className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-3"
        >
          <div className="h-14 w-14 shrink-0 animate-pulse rounded-lg bg-zinc-200" />
          <div className="flex-1 space-y-2">
            <div className="h-3.5 w-24 animate-pulse rounded bg-zinc-200" />
            <div className="h-4 w-28 animate-pulse rounded bg-zinc-200" />
            <div className="h-3 w-20 animate-pulse rounded bg-zinc-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

// Modal de busca e seleção manual de qualquer Pokémon elegível para um slot específico do time
export function PokemonPickerModal({ slot, slots, options, onPickPokemon, onClose }) {
  const initialType = CORE_ROLE_TYPES.has(slot.role) ? slot.role : null;
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState(initialType);
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [failedSlugs, setFailedSlugs] = useState(() => new Set());
  const [fetchState, setFetchState] = useState({
    resolvedKey: null,
    data: null,
    error: null,
  });

  const searchInputRef = useRef(null);
  const deferredSearch = useDeferredValue(debouncedSearch);

  // Foca a busca ao abrir o modal e trava a rolagem da página de fundo
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    searchInputRef.current?.focus();

    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Fecha o seletor ao pressionar Esc
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  // Aguarda um instante após a digitação para não disparar uma requisição por letra
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) {
      return;
    }

    const timerId = window.setTimeout(() => {
      setDebouncedSearch(trimmed);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timerId);
  }, [searchInput, debouncedSearch]);

  const queryUrl = buildCandidatesUrl({
    options,
    type: selectedType,
    search: deferredSearch,
    page,
  });
  const requestKey = `${queryUrl}|${reloadNonce}`;
  const cachedData = reloadNonce === 0 ? PICKER_QUERY_CACHE.get(queryUrl) : undefined;

  useEffect(() => {
    if (cachedData !== undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(queryUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            payload?.error ?? "Não foi possível carregar os Pokémon elegíveis no momento.",
          );
        }
        return await response.json();
      })
      .then((result) => {
        PICKER_QUERY_CACHE.set(queryUrl, result);
        setFetchState({
          resolvedKey: requestKey,
          data: result,
          error: null,
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFetchState((previous) => ({
          resolvedKey: requestKey,
          data: previous.data,
          error:
            err instanceof Error ? err.message : "Erro inesperado ao buscar os Pokémon elegíveis.",
        }));
      });

    return () => controller.abort();
  }, [cachedData, queryUrl, requestKey]);

  const data = cachedData ?? fetchState.data;
  const isLoading = cachedData === undefined && fetchState.resolvedKey !== requestKey;
  const error =
    cachedData === undefined && fetchState.resolvedKey === requestKey ? fetchState.error : null;

  // Mapeia rapidamente quem já ocupa outros slots para impedir espécies repetidas no time
  const otherSlotBySpecies = useMemo(() => {
    const map = new Map();
    for (const item of slots) {
      if (item.slotIndex === slot.slotIndex) {
        continue;
      }
      const active = item.recommendations[item.selectedIndex];
      if (active) {
        map.set(active.nationalDexNumber, item.slotIndex);
      }
    }
    return map;
  }, [slot.slotIndex, slots]);

  const currentActiveSlug = slot.recommendations[slot.selectedIndex]?.slug ?? null;
  const genMeta = GENERATION_BY_ID.get(options.generation);
  const roleLabel = ROLE_LABELS[slot.role] ?? "Cobertura";
  const items = data?.items ?? [];

  const handleMarkImageFailed = useCallback((slug) => {
    setFailedSlugs((prev) => {
      if (prev.has(slug)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(slug);
      return next;
    });
  }, []);

  const handleTypeSelect = useCallback((nextType) => {
    setSelectedType((current) => (current === nextType ? null : nextType));
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleClearFilters = useCallback(() => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedType(null);
    setPage(1);
    setReloadNonce(0);
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pokemon-picker-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Cabeçalho temático da Pokédex indicando o slot e as regras da geração */}
        <div className="flex items-center justify-between gap-3 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] px-4 py-3 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="pokedex-lens h-7 w-7 shrink-0 rounded-full" />
            <div className="min-w-0">
              <h2
                id="pokemon-picker-modal-title"
                className="truncate text-base font-extrabold tracking-tight text-white sm:text-lg"
              >
                Escolher Pokémon — Slot {slot.slotIndex + 1} ({roleLabel})
              </h2>
              <p className="truncate text-xs font-medium text-red-100">
                Gen {genMeta?.romanNumeral ?? options.generation} • Formas finais elegíveis
                {options.onlyNewInGeneration ? " • Apenas novos da geração" : ""}
                {options.includeSpecial ? " • Com Lendários/Míticos/Paradox" : ""}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar seletor manual de Pokémon"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-300/40 bg-[var(--pokedex-red-dark)] text-white transition-colors hover:bg-zinc-950"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Barra fixa de busca por nome/número e filtro por tipagem */}
        <div className="space-y-3 border-b border-zinc-200 bg-zinc-50 px-4 py-3.5 sm:px-6">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Buscar por nome ou número (ex.: Gengar, #0130, Alola...)"
                aria-label="Buscar Pokémon elegível por nome ou número"
                className="w-full rounded-xl border-2 border-zinc-200 bg-white py-2 pr-9 pl-10 text-sm font-medium text-zinc-900 placeholder:text-zinc-400 focus:border-[var(--pokedex-blue)] focus:outline-none"
              />
              {searchInput ? (
                <button
                  type="button"
                  onClick={() => setSearchInput("")}
                  aria-label="Limpar busca"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 sm:justify-end">
              {data ? (
                <span className="font-mono font-semibold text-zinc-700">
                  {data.total} {data.total === 1 ? "elegível" : "elegíveis"}
                </span>
              ) : null}
              {selectedType !== null || searchInput.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-bold text-zinc-700 transition-colors hover:border-[var(--pokedex-red)] hover:text-[var(--pokedex-red)]"
                >
                  Limpar filtros
                </button>
              ) : null}
            </div>
          </div>

          <div
            role="group"
            aria-label="Filtrar candidatos por tipo"
            className="flex flex-wrap gap-1.5"
          >
            <button
              type="button"
              onClick={() => {
                setSelectedType(null);
                setPage(1);
                setReloadNonce(0);
              }}
              aria-pressed={selectedType === null}
              className={
                selectedType === null
                  ? "rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white shadow-2xs"
                  : "rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 transition-colors hover:border-zinc-400"
              }
            >
              Todos
            </button>

            {POKEMON_TYPES.map((type) => {
              const style = POKEMON_TYPE_STYLES[type];
              const isSelected = selectedType === type;
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() => handleTypeSelect(type)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? `rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase shadow-2xs ring-2 ring-zinc-900/20 ${style.badgeClass}`
                      : `rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase opacity-80 transition-opacity hover:opacity-100 ${style.softClass}`
                  }
                >
                  {style.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grade rolável de Pokémon elegíveis */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {error ? (
            <div
              role="alert"
              className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-red-200 bg-red-50 p-8 text-center"
            >
              <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-red-900">
                  Erro ao carregar os Pokémon elegíveis
                </p>
                <p className="mt-1 text-xs text-red-700">{error}</p>
              </div>
              <button
                type="button"
                onClick={() => setReloadNonce((prev) => prev + 1)}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-xs font-bold text-white hover:bg-[var(--pokedex-red-dark)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : isLoading && items.length === 0 ? (
            <PickerGridSkeleton />
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-zinc-300 bg-zinc-50 p-10 text-center">
              <SearchX className="h-9 w-9 text-zinc-400" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-zinc-900">
                  Nenhum Pokémon elegível encontrado
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Tente outro nome, remova o filtro de tipo ou ajuste as regras da geração.
                </p>
              </div>
              {selectedType !== null || searchInput.trim().length > 0 ? (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="rounded-xl bg-zinc-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-zinc-700"
                >
                  Mostrar todos os elegíveis
                </button>
              ) : null}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-2.5 transition-opacity duration-150 sm:grid-cols-2 lg:grid-cols-3 ${isLoading ? "opacity-60" : "opacity-100"}`}
            >
              {items.map((pokemon) => {
                const isCurrent = pokemon.slug === currentActiveSlug;
                const usedInSlotIndex = otherSlotBySpecies.get(pokemon.nationalDexNumber);
                const isInAnotherSlot = usedInSlotIndex !== undefined;
                const attackerMeta = ATTACKER_BADGE[getAttackerProfile(pokemon)];
                const AttackerIcon = attackerMeta.icon;
                const regionalBadge = pokemon.regionalForm
                  ? REGIONAL_BADGE_STYLES[pokemon.regionalForm]
                  : null;
                const imageSrc =
                  failedSlugs.has(pokemon.slug) && pokemon.fallbackSpriteUrl
                    ? pokemon.fallbackSpriteUrl
                    : pokemon.spriteUrl;

                return (
                  <button
                    key={pokemon.slug}
                    type="button"
                    disabled={isInAnotherSlot}
                    onClick={() => {
                      if (isCurrent) {
                        onClose();
                        return;
                      }
                      onPickPokemon(pokemon);
                    }}
                    className={
                      isCurrent
                        ? "flex cursor-pointer items-center gap-3 rounded-xl border-2 border-[var(--pokedex-red)] bg-red-50/70 p-2.5 text-left shadow-2xs transition-all"
                        : isInAnotherSlot
                          ? "flex cursor-not-allowed items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-100/80 p-2.5 text-left opacity-65"
                          : "flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-200 bg-white p-2.5 text-left transition-all hover:border-[var(--pokedex-blue)] hover:bg-sky-50/40 hover:shadow-xs"
                    }
                  >
                    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-zinc-50">
                      <Image
                        src={imageSrc}
                        alt={pokemon.displayName}
                        width={56}
                        height={56}
                        className="h-14 w-14 object-contain"
                        onError={() => handleMarkImageFailed(pokemon.slug)}
                      />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex min-w-0 items-center gap-1">
                          <span className="font-mono text-[10px] font-bold text-zinc-500">
                            {formatDexNumber(pokemon.nationalDexNumber)}
                          </span>
                          {regionalBadge ? (
                            <span
                              className={`rounded border px-1 py-0 text-[9px] font-bold uppercase ${regionalBadge.badgeClass}`}
                            >
                              {regionalBadge.label}
                            </span>
                          ) : null}
                        </div>

                        {isCurrent ? (
                          <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[var(--pokedex-red)] px-1.5 py-0.5 text-[9px] font-extrabold text-white uppercase">
                            <Check className="h-2.5 w-2.5" aria-hidden="true" />
                            Atual
                          </span>
                        ) : isInAnotherSlot ? (
                          <span className="shrink-0 rounded-md bg-zinc-200 px-1.5 py-0.5 text-[9px] font-bold text-zinc-700 uppercase">
                            Slot {usedInSlotIndex + 1}
                          </span>
                        ) : null}
                      </div>

                      <p className="truncate text-sm font-extrabold text-zinc-900">
                        {pokemon.displayName}
                      </p>

                      <div className="flex flex-wrap items-center gap-1">
                        {pokemon.types.map((type) => (
                          <PokemonTypeBadge key={type} type={type} />
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 pt-0.5">
                        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-yellow-300">
                          BST {pokemon.bst}
                        </span>
                        <span
                          className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0.5 text-[10px] font-bold ${attackerMeta.badgeClass}`}
                        >
                          <AttackerIcon className="h-2.5 w-2.5" aria-hidden="true" />
                          {attackerMeta.label}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Rodapé com paginação quando há mais de uma página de candidatos */}
        {data && data.totalPages > 1 ? (
          <div className="flex items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 sm:px-6">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              <span>Anterior</span>
            </button>

            <span className="font-mono text-xs font-bold text-zinc-700">
              Página {data.page} de {data.totalPages}
            </span>

            <button
              type="button"
              disabled={page >= data.totalPages || isLoading}
              onClick={() => setPage((current) => Math.min(data.totalPages, current + 1))}
              className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <span>Próxima</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
