"use client";

import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { LruCache } from "@/lib/lru-cache";
import type { GenerationId, PaginatedPokemonResult, PokemonTypeName } from "@/types/pokemon";

const CLIENT_QUERY_CACHE = new LruCache<string, PaginatedPokemonResult>({
  maxEntries: 80,
  defaultTtlMs: 1000 * 60 * 10, // 10 minutes
});

const SEARCH_DEBOUNCE_MS = 220;

interface PokedexQueryKeyParams {
  page: number;
  pageSize: number;
  search: string;
  type: PokemonTypeName | null;
  generation: GenerationId | null;
  onlyNewInGeneration: boolean;
}

interface FetchState {
  resolvedKey: string | null;
  data: PaginatedPokemonResult | null;
  error: string | null;
}

function buildApiUrl(params: PokedexQueryKeyParams): string {
  const qs = new URLSearchParams();
  qs.set("page", String(params.page));
  qs.set("pageSize", String(params.pageSize));
  if (params.search) {
    qs.set("search", params.search);
  }
  if (params.type) {
    qs.set("type", params.type);
  }
  if (params.generation !== null) {
    qs.set("generation", String(params.generation));
    if (params.onlyNewInGeneration) {
      qs.set("onlyNew", "true");
    }
  }
  return `/api/pokedex?${qs.toString()}`;
}

export interface UsePokedexQueryOptions {
  initialData: PaginatedPokemonResult | null;
  pageSize?: number;
}

export function usePokedexQuery({ initialData, pageSize = 24 }: UsePokedexQueryOptions) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState<PokemonTypeName | null>(null);
  const [selectedGeneration, setSelectedGeneration] = useState<GenerationId | null>(null);
  const [onlyNewInGeneration, setOnlyNewInGeneration] = useState(false);
  const [page, setPage] = useState(initialData?.page ?? 1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [fetchState, setFetchState] = useState<FetchState>(() => {
    if (!initialData) {
      return { resolvedKey: null, data: null, error: null };
    }

    const initialUrl = buildApiUrl({
      page: initialData.page,
      pageSize: initialData.pageSize,
      search: "",
      type: null,
      generation: null,
      onlyNewInGeneration: false,
    });
    CLIENT_QUERY_CACHE.set(initialUrl, initialData);
    return {
      resolvedKey: `${initialUrl}|0`,
      data: initialData,
      error: null,
    };
  });

  const deferredSearch = useDeferredValue(debouncedSearch);

  // Debounce search input while keeping typing immediately responsive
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

  const queryUrl = buildApiUrl({
    page,
    pageSize,
    search: deferredSearch,
    type: selectedType,
    generation: selectedGeneration,
    onlyNewInGeneration: selectedGeneration !== null && onlyNewInGeneration,
  });
  const requestKey = `${queryUrl}|${reloadNonce}`;
  const cachedResult = reloadNonce === 0 ? CLIENT_QUERY_CACHE.get(queryUrl) : undefined;

  useEffect(() => {
    if (cachedResult !== undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(queryUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(
            payload?.error ?? "Erro ao carregar os Pokémon. Tente novamente em instantes.",
          );
        }
        return (await response.json()) as PaginatedPokemonResult;
      })
      .then((result) => {
        CLIENT_QUERY_CACHE.set(queryUrl, result);
        setFetchState({
          resolvedKey: requestKey,
          data: result,
          error: null,
        });
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFetchState((previous) => ({
          resolvedKey: requestKey,
          data: previous.data,
          error:
            err instanceof Error
              ? err.message
              : "Não foi possível consultar a Pokédex neste momento.",
        }));
      });

    return () => controller.abort();
  }, [cachedResult, queryUrl, requestKey]);

  // Derive visible state during render (no synchronous setState inside effects)
  const data = cachedResult ?? fetchState.data;
  const isLoading = cachedResult === undefined && fetchState.resolvedKey !== requestKey;
  const error =
    cachedResult === undefined && fetchState.resolvedKey === requestKey ? fetchState.error : null;

  const handleSearchChange = useCallback((value: string) => {
    setSearchInput(value);
  }, []);

  const handleTypeChange = useCallback((nextType: PokemonTypeName | null) => {
    setSelectedType((current) => (current === nextType ? null : nextType));
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleGenerationChange = useCallback((nextGen: GenerationId | null) => {
    setSelectedGeneration(nextGen);
    if (nextGen === null) {
      setOnlyNewInGeneration(false);
    }
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleOnlyNewChange = useCallback((onlyNew: boolean) => {
    setOnlyNewInGeneration(onlyNew);
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handlePageChange = useCallback((nextPage: number) => {
    setPage(nextPage);
    setReloadNonce(0);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  const handleResetFilters = useCallback(() => {
    setSearchInput("");
    setDebouncedSearch("");
    setSelectedType(null);
    setSelectedGeneration(null);
    setOnlyNewInGeneration(false);
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleRetry = useCallback(() => {
    setReloadNonce((prev) => prev + 1);
  }, []);

  const prefetchPage = useCallback(
    (targetPage: number) => {
      if (targetPage < 1 || (data && targetPage > data.totalPages)) {
        return;
      }
      const targetUrl = buildApiUrl({
        page: targetPage,
        pageSize,
        search: deferredSearch,
        type: selectedType,
        generation: selectedGeneration,
        onlyNewInGeneration: selectedGeneration !== null && onlyNewInGeneration,
      });

      if (CLIENT_QUERY_CACHE.has(targetUrl)) {
        return;
      }

      void fetch(targetUrl)
        .then((res) => (res.ok ? (res.json() as Promise<PaginatedPokemonResult>) : null))
        .then((result) => {
          if (result) {
            CLIENT_QUERY_CACHE.set(targetUrl, result);
          }
        })
        .catch(() => {
          // Best-effort prefetch
        });
    },
    [data, deferredSearch, onlyNewInGeneration, pageSize, selectedGeneration, selectedType],
  );

  const hasActiveFilters =
    searchInput.trim().length > 0 || selectedType !== null || selectedGeneration !== null;

  return {
    data,
    isLoading,
    isSearching: searchInput.trim() !== debouncedSearch,
    error,
    searchInput,
    selectedType,
    selectedGeneration,
    onlyNewInGeneration,
    page,
    hasActiveFilters,
    onSearchChange: handleSearchChange,
    onTypeChange: handleTypeChange,
    onGenerationChange: handleGenerationChange,
    onOnlyNewChange: handleOnlyNewChange,
    onPageChange: handlePageChange,
    onResetFilters: handleResetFilters,
    onRetry: handleRetry,
    prefetchPage,
  };
}
