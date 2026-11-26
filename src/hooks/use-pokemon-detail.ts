"use client";

import { useEffect, useState } from "react";
import { LruCache } from "@/lib/lru-cache";
import type { PokemonDetail } from "@/types/pokemon";

const CLIENT_DETAIL_CACHE = new LruCache<string, PokemonDetail>({
  maxEntries: 120,
  defaultTtlMs: 1000 * 60 * 15, // 15 minutes
});

const IN_FLIGHT_PREFETCH = new Set<string>();

interface DetailFetchState {
  resolvedKey: string | null;
  detail: PokemonDetail | null;
  error: string | null;
}

export function prefetchPokemonDetail(slug: string): void {
  const normalized = slug.trim().toLowerCase();
  if (!normalized || CLIENT_DETAIL_CACHE.has(normalized) || IN_FLIGHT_PREFETCH.has(normalized)) {
    return;
  }

  IN_FLIGHT_PREFETCH.add(normalized);
  void fetch(`/api/pokemon/${encodeURIComponent(normalized)}`)
    .then((response) => (response.ok ? (response.json() as Promise<PokemonDetail>) : null))
    .then((detail) => {
      if (detail) {
        CLIENT_DETAIL_CACHE.set(normalized, detail);
        CLIENT_DETAIL_CACHE.set(detail.slug, detail);
      }
    })
    .catch(() => {
      // Best-effort hover prefetch
    })
    .finally(() => {
      IN_FLIGHT_PREFETCH.delete(normalized);
    });
}

export function usePokemonDetail(slug: string | null) {
  const normalizedSlug = slug ? slug.trim().toLowerCase() : null;
  const [reloadNonce, setReloadNonce] = useState(0);
  const [fetchState, setFetchState] = useState<DetailFetchState>({
    resolvedKey: null,
    detail: null,
    error: null,
  });

  const requestKey = normalizedSlug ? `${normalizedSlug}|${reloadNonce}` : null;
  const cachedDetail =
    normalizedSlug && reloadNonce === 0 ? CLIENT_DETAIL_CACHE.get(normalizedSlug) : undefined;

  useEffect(() => {
    if (!normalizedSlug || !requestKey || cachedDetail !== undefined) {
      return;
    }

    const controller = new AbortController();

    fetch(`/api/pokemon/${encodeURIComponent(normalizedSlug)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as { error?: string } | null;
          throw new Error(payload?.error ?? "Não foi possível carregar os detalhes deste Pokémon.");
        }
        return (await response.json()) as PokemonDetail;
      })
      .then((detail) => {
        CLIENT_DETAIL_CACHE.set(normalizedSlug, detail);
        CLIENT_DETAIL_CACHE.set(detail.slug, detail);
        setFetchState({
          resolvedKey: requestKey,
          detail,
          error: null,
        });
      })
      .catch((err: unknown) => {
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
  }, [cachedDetail, normalizedSlug, requestKey]);

  const retry = () => {
    setReloadNonce((prev) => prev + 1);
  };

  if (!normalizedSlug || !requestKey) {
    return {
      detail: null,
      isLoading: false,
      error: null,
      retry,
    };
  }

  const detail = cachedDetail ?? fetchState.detail;
  const isLoading = cachedDetail === undefined && fetchState.resolvedKey !== requestKey;
  const error =
    cachedDetail === undefined && fetchState.resolvedKey === requestKey ? fetchState.error : null;

  return {
    detail,
    isLoading,
    error,
    retry,
  };
}
