"use client";

import { useCallback, useDeferredValue, useEffect, useState } from "react";
import { LruCache } from "@/lib/lru-cache";

// Guarda no navegador as últimas 80 buscas feitas na Pokédex para que voltar de página seja instantâneo
const CLIENT_QUERY_CACHE = new LruCache({
  maxEntries: 80,
  defaultTtlMs: 1000 * 60 * 10, // 10 minutos
});

// Pequena pausa após o usuário parar de digitar para evitar disparar buscas a cada letra
const SEARCH_DEBOUNCE_MS = 220;

function buildApiUrl(params) {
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

// Controla busca em tempo real, filtros, paginação e pré-carregamento da Pokédex
export function usePokedexQuery({ initialData, pageSize = 24 }) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedType, setSelectedType] = useState(null);
  const [selectedGeneration, setSelectedGeneration] = useState(null);
  const [onlyNewInGeneration, setOnlyNewInGeneration] = useState(false);
  const [page, setPage] = useState(initialData?.page ?? 1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const initialUrl = initialData
    ? buildApiUrl({
        page: initialData.page,
        pageSize: initialData.pageSize,
        search: "",
        type: null,
        generation: null,
        onlyNewInGeneration: false,
      })
    : null;

  // Já aproveita os dados iniciais enviados pelo servidor sem acessar relógio ou cache durante o SSR
  const [fetchState, setFetchState] = useState(() => {
    if (!initialData || !initialUrl) {
      return { resolvedKey: null, data: null, error: null };
    }

    return {
      resolvedKey: `${initialUrl}|0`,
      data: initialData,
      error: null,
    };
  });

  // Registra os dados iniciais no cache do navegador apenas após montar, preservando o HTML estático do servidor
  useEffect(() => {
    if (initialData && initialUrl && !CLIENT_QUERY_CACHE.has(initialUrl)) {
      CLIENT_QUERY_CACHE.set(initialUrl, initialData);
    }
  }, [initialData, initialUrl]);

  const deferredSearch = useDeferredValue(debouncedSearch);

  // Espera um breve instante depois que o usuário digita antes de atualizar a busca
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
  const isInitialQuery = Boolean(
    initialData && initialUrl && queryUrl === initialUrl && reloadNonce === 0,
  );
  const cachedResult = isInitialQuery
    ? initialData
    : typeof window !== "undefined" && reloadNonce === 0
      ? CLIENT_QUERY_CACHE.get(queryUrl)
      : undefined;

  // Busca os Pokémon na API apenas quando o resultado ainda não está guardado na memória
  useEffect(() => {
    if (cachedResult !== undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(queryUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(
            payload?.error ?? "Erro ao carregar os Pokémon. Tente novamente em instantes.",
          );
        }
        return await response.json();
      })
      .then((result) => {
        CLIENT_QUERY_CACHE.set(queryUrl, result);
        setFetchState({
          resolvedKey: requestKey,
          data: result,
          error: null,
        });
      })
      .catch((err) => {
        // Ignora cancelamentos intencionais feitos quando o usuário muda o filtro rápido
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

  // Calcula diretamente o que exibir na tela sem precisar de efeitos extras
  const data = cachedResult ?? fetchState.data;
  const isLoading = cachedResult === undefined && fetchState.resolvedKey !== requestKey;
  const error =
    cachedResult === undefined && fetchState.resolvedKey === requestKey ? fetchState.error : null;

  const handleSearchChange = useCallback((value) => {
    setSearchInput(value);
  }, []);

  const handleTypeChange = useCallback((nextType) => {
    setSelectedType((current) => (current === nextType ? null : nextType));
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleGenerationChange = useCallback((nextGen) => {
    setSelectedGeneration(nextGen);
    if (nextGen === null) {
      setOnlyNewInGeneration(false);
    }
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handleOnlyNewChange = useCallback((onlyNew) => {
    setOnlyNewInGeneration(onlyNew);
    setPage(1);
    setReloadNonce(0);
  }, []);

  const handlePageChange = useCallback((nextPage) => {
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

  // Quando o usuário passa o mouse sobre "Próxima" ou "Anterior", já adianta o carregamento
  const prefetchPage = useCallback(
    (targetPage) => {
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
        .then((res) => (res.ok ? res.json() : null))
        .then((result) => {
          if (result) {
            CLIENT_QUERY_CACHE.set(targetUrl, result);
          }
        })
        .catch(() => {});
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
