"use client";

import { useEffect, useState } from "react";
import { LruCache } from "@/lib/lru-cache";

// Guarda na memória os últimos 120 Pokémon inspecionados para abrir o modal quase na hora
const CLIENT_DETAIL_CACHE = new LruCache({
  maxEntries: 120,
  defaultTtlMs: 1000 * 60 * 15, // 15 minutos
});

// Versão da resposta de detalhes para evitar que o navegador reaproveite dados antigos
const DETAIL_API_VERSION = "3";
const IN_FLIGHT_PREFETCH = new Set();

function buildDetailUrl(slug) {
  return `/api/pokemon/${encodeURIComponent(slug)}?v=${DETAIL_API_VERSION}`;
}

function cacheKeyFor(slug) {
  return `v${DETAIL_API_VERSION}:${slug}`;
}

// Adianta o carregamento dos detalhes quando o usuário passa o mouse por cima de um card
export function prefetchPokemonDetail(slug) {
  const normalized = slug.trim().toLowerCase();
  const key = cacheKeyFor(normalized);
  if (!normalized || CLIENT_DETAIL_CACHE.has(key) || IN_FLIGHT_PREFETCH.has(key)) {
    return;
  }

  IN_FLIGHT_PREFETCH.add(key);
  void fetch(buildDetailUrl(normalized))
    .then((response) => (response.ok ? response.json() : null))
    .then((detail) => {
      if (detail) {
        CLIENT_DETAIL_CACHE.set(key, detail);
        CLIENT_DETAIL_CACHE.set(cacheKeyFor(detail.slug), detail);
      }
    })
    .catch(() => {})
    .finally(() => {
      IN_FLIGHT_PREFETCH.delete(key);
    });
}

// Busca os detalhes completos do Pokémon aberto no modal (golpes, evoluções, capturas e gerações)
export function usePokemonDetail(slug) {
  const normalizedSlug = slug ? slug.trim().toLowerCase() : null;
  const [reloadNonce, setReloadNonce] = useState(0);
  const [fetchState, setFetchState] = useState({
    resolvedKey: null,
    detail: null,
    error: null,
  });

  const cacheKey = normalizedSlug ? cacheKeyFor(normalizedSlug) : null;
  const requestKey = cacheKey ? `${cacheKey}|${reloadNonce}` : null;
  const cachedDetail =
    cacheKey && reloadNonce === 0 ? CLIENT_DETAIL_CACHE.get(cacheKey) : undefined;

  useEffect(() => {
    if (!normalizedSlug || !cacheKey || !requestKey || cachedDetail !== undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(buildDetailUrl(normalizedSlug), {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = await response.json().catch(() => null);
          throw new Error(payload?.error ?? "Não foi possível carregar os detalhes deste Pokémon.");
        }
        return await response.json();
      })
      .then((detail) => {
        CLIENT_DETAIL_CACHE.set(cacheKey, detail);
        CLIENT_DETAIL_CACHE.set(cacheKeyFor(detail.slug), detail);
        setFetchState({
          resolvedKey: requestKey,
          detail,
          error: null,
        });
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setFetchState((previous) => ({
          resolvedKey: requestKey,
          detail: previous.detail,
          error:
            err instanceof Error ? err.message : "Erro inesperado ao carregar detalhes do Pokémon.",
        }));
      });

    return () => controller.abort();
  }, [cacheKey, cachedDetail, normalizedSlug, requestKey]);

  const retry = () => {
    setReloadNonce((prev) => prev + 1);
  };

  if (!normalizedSlug || !requestKey) {
    return { detail: null, isLoading: false, error: null, retry };
  }

  const detail = cachedDetail ?? fetchState.detail;
  const isLoading = cachedDetail === undefined && fetchState.resolvedKey !== requestKey;
  const error =
    cachedDetail === undefined && fetchState.resolvedKey === requestKey ? fetchState.error : null;

  return { detail, isLoading, error, retry };
}
