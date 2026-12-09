"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";
import { buildPokemonDetailHref } from "@/lib/pokemon-routes";
import { REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { PokemonDetailContent } from "@/components/pokedex/pokemon-detail-content";

function getBackButtonLabel(returnOrigin) {
  return returnOrigin === "team-builder" ? "Voltar para o Team Builder" : "Voltar para a Pokédex";
}

// Esqueleto de carregamento da página dedicada exibido no fallback do <Suspense>
export function PokemonDetailPageSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Carregando detalhes do Pokémon">
      <div className="h-9 w-48 animate-pulse rounded-xl bg-zinc-200" />

      <div className="overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-lg">
        <div className="h-20 animate-pulse border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)]/90" />
        <div className="space-y-6 p-5 sm:p-6">
          <div className="h-14 animate-pulse rounded-xl bg-zinc-100" />
          <div className="grid grid-cols-1 gap-5 md:grid-cols-[14.5rem_1fr]">
            <div className="h-60 animate-pulse rounded-2xl bg-zinc-200" />
            <div className="space-y-4">
              <div className="flex gap-2">
                <div className="h-7 w-24 animate-pulse rounded-full bg-zinc-200" />
                <div className="h-7 w-24 animate-pulse rounded-full bg-zinc-100" />
              </div>
              <div className="space-y-2.5 rounded-xl border border-zinc-200 p-4">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="h-3 w-full animate-pulse rounded-full bg-zinc-200" />
                ))}
              </div>
            </div>
          </div>
          <div className="h-48 animate-pulse rounded-2xl bg-zinc-100" />
        </div>
      </div>
    </div>
  );
}

// Estado de erro recuperável para falhas temporárias da PokéAPI ou rede na página /pokemon/[slug]
export function PokemonDetailErrorState({
  slug,
  message,
  returnHref = "/",
  returnOrigin = "pokedex",
}) {
  const router = useRouter();
  const [isRetrying, setIsRetrying] = useState(false);

  const handleRetry = () => {
    setIsRetrying(true);
    router.refresh();
    window.setTimeout(() => setIsRetrying(false), 800);
  };

  return (
    <div className="space-y-5">
      <div>
        <Link
          href={returnHref}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-800 shadow-2xs transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50 hover:text-[var(--pokedex-red)] sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{getBackButtonLabel(returnOrigin)}</span>
        </Link>
      </div>

      <section
        role="alert"
        className="flex flex-col items-center justify-center gap-4 rounded-2xl border-2 border-red-200 bg-white p-10 text-center shadow-sm"
      >
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </span>

        <div className="max-w-md space-y-1.5">
          <h1 className="text-lg font-extrabold text-zinc-900">
            Não foi possível carregar os detalhes de {slug}
          </h1>
          <p className="text-sm text-zinc-600">
            {message ||
              "A PokéAPI apresentou instabilidade temporária. Tente novamente em instantes."}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={handleRetry}
            disabled={isRetrying}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-sm font-bold text-white shadow-xs transition-colors hover:bg-[var(--pokedex-red-dark)] disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRetrying ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isRetrying ? "Recarregando..." : "Tentar novamente"}</span>
          </button>

          <Link
            href={returnHref}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-zinc-50 px-4 py-2 text-sm font-bold text-zinc-800 transition-colors hover:bg-zinc-100"
          >
            <span>{getBackButtonLabel(returnOrigin)}</span>
          </Link>
        </div>
      </section>
    </div>
  );
}

// Casca client da página dedicada /pokemon/[slug] com botão Voltar inteligente e sincronização de URL
export function PokemonDetailPageView({
  detail,
  initialTab = "overview",
  initialGeneration = null,
  returnHref = "/",
  returnOrigin = "pokedex",
  hasExplicitOrigin = false,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedGeneration, setSelectedGeneration] = useState(initialGeneration);

  const originParam = hasExplicitOrigin ? returnHref : null;

  // Mantém tab, gen e origem sincronizados na barra de endereço sem empilhar histórico a cada clique
  const syncUrlContext = useCallback(
    (nextTab, nextGeneration) => {
      if (typeof window === "undefined") {
        return;
      }
      const nextUrl = buildPokemonDetailHref(detail.slug, {
        tab: nextTab,
        generation: nextGeneration,
        from: originParam,
      });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (nextUrl !== currentUrl) {
        window.history.replaceState(window.history.state, "", nextUrl);
      }
    },
    [detail.slug, originParam],
  );

  const handleTabChange = useCallback(
    (nextTab) => {
      setActiveTab(nextTab);
      syncUrlContext(nextTab, selectedGeneration);
    },
    [selectedGeneration, syncUrlContext],
  );

  const handleGenerationChange = useCallback(
    (nextGeneration) => {
      setSelectedGeneration(nextGeneration);
      syncUrlContext(activeTab, nextGeneration);
    },
    [activeTab, syncUrlContext],
  );

  const buildPokemonHref = useCallback(
    (targetSlug) =>
      buildPokemonDetailHref(targetSlug, {
        generation: selectedGeneration,
        from: originParam,
      }),
    [originParam, selectedGeneration],
  );

  const regionalBadge = detail.regionalForm ? REGIONAL_BADGE_STYLES[detail.regionalForm] : null;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={returnHref}
          className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-800 shadow-2xs transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50 hover:text-[var(--pokedex-red)] sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>{getBackButtonLabel(returnOrigin)}</span>
        </Link>
      </div>

      <article className="overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-lg">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] px-4 py-4 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="pokedex-lens h-8 w-8 shrink-0 rounded-full" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                  {detail.displayName}
                </h1>
                {regionalBadge ? (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-extrabold uppercase ${regionalBadge.badgeClass}`}
                  >
                    {regionalBadge.label}
                  </span>
                ) : null}
              </div>
              <p className="font-mono text-xs font-semibold text-red-100">
                Pokédex Nacional {formatDexNumber(detail.nationalDexNumber)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-red-300" />
            <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-yellow-300" />
            <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-emerald-400" />
          </div>
        </header>

        <PokemonDetailContent
          key={detail.slug}
          detail={detail}
          mode="page"
          initialTab={initialTab}
          initialGeneration={initialGeneration}
          buildPokemonHref={buildPokemonHref}
          onTabChange={handleTabChange}
          onGenerationChange={handleGenerationChange}
        />
      </article>
    </div>
  );
}
