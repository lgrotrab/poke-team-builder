"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ExternalLink, RefreshCw, X } from "lucide-react";
import { buildPokemonDetailHref } from "@/lib/pokemon-routes";
import { formatDexNumber } from "@/lib/pokemon-styles";
import { usePokemonDetail } from "@/lib/use-pokemon-details";
import { EntryDetailOverlay } from "@/components/pokedex/entry-detail-overlay";
import { PokemonDetailContent } from "@/components/pokedex/pokemon-detail-content";

function DetailModalSkeleton() {
  return (
    <div className="space-y-6 p-5 sm:p-6" aria-busy="true" aria-label="Carregando detalhes">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[14rem_1fr]">
        <div className="h-52 animate-pulse rounded-2xl bg-zinc-200" />
        <div className="space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-zinc-200" />
          <div className="flex gap-2">
            <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-200" />
            <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-100" />
          </div>
          <div className="space-y-2 pt-2">
            {Array.from({ length: 6 }, (_, idx) => (
              <div key={idx} className="h-2.5 w-full animate-pulse rounded-full bg-zinc-200" />
            ))}
          </div>
        </div>
      </div>
      <div className="h-44 animate-pulse rounded-2xl bg-zinc-100" />
    </div>
  );
}

// Janela de inspeção rápida no Team Builder; reutiliza PokemonDetailContent e mantém link para a página completa
export function PokemonDetailModal({
  slug,
  initialSummary,
  initialGeneration = null,
  teamSlots = null,
  onAssignToTeamSlot = null,
  onSelectSlug,
  onClose,
}) {
  const { detail, isLoading, error, retry } = usePokemonDetail(slug);
  const [inspectedEntry, setInspectedEntry] = useState(null);
  const hasInspectedEntry = inspectedEntry !== null;

  const handleSelectSlug = useCallback(
    (nextSlug) => {
      setInspectedEntry(null);
      onSelectSlug(nextSlug);
    },
    [onSelectSlug],
  );

  // Trava a rolagem da página de fundo enquanto o modal está aberto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Esc fecha primeiro o painel de move/habilidade; se não houver painel aberto, fecha o modal
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key !== "Escape") {
        return;
      }
      if (hasInspectedEntry) {
        setInspectedEntry(null);
        return;
      }
      onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasInspectedEntry, onClose]);

  const activeSlug = detail?.slug ?? slug;
  const titleName =
    detail?.displayName ??
    (initialSummary?.slug === slug ? initialSummary.displayName : slug.toUpperCase());
  const titleDex =
    detail?.nationalDexNumber ??
    (initialSummary?.slug === slug ? initialSummary.nationalDexNumber : null);

  const fullPageHref = buildPokemonDetailHref(activeSlug, {
    generation: initialGeneration,
    from: "/team-builder",
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pokemon-detail-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] px-4 py-3 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="pokedex-lens h-7 w-7 shrink-0 rounded-full" />
            <div className="min-w-0">
              <h2
                id="pokemon-detail-modal-title"
                className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl"
              >
                {titleName}
              </h2>
              {titleDex ? (
                <p className="font-mono text-xs font-semibold text-red-100">
                  Pokédex Nacional {formatDexNumber(titleDex)}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link
              href={fullPageHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Abrir página completa de ${titleName} em nova aba`}
              className="inline-flex items-center gap-1.5 rounded-xl border border-yellow-300/60 bg-zinc-950/85 px-3 py-2 text-xs font-bold text-yellow-300 transition-colors hover:border-yellow-300 hover:bg-zinc-950"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Abrir página completa</span>
            </Link>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar modal de detalhes"
              className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-red-300/40 bg-[var(--pokedex-red-dark)] text-white transition-colors hover:bg-zinc-950"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="overflow-y-auto">
          {error ? (
            <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
              <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-zinc-900">
                  Não foi possível carregar os detalhes
                </p>
                <p className="mt-1 text-sm text-zinc-600">{error}</p>
              </div>
              <button
                type="button"
                onClick={retry}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--pokedex-red-dark)]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : !detail ? (
            <DetailModalSkeleton />
          ) : (
            <PokemonDetailContent
              key={detail.slug}
              detail={detail}
              mode="modal"
              isUpdating={isLoading}
              initialGeneration={initialGeneration}
              teamSlots={teamSlots}
              onAssignToTeamSlot={onAssignToTeamSlot}
              onNavigateToTeamBuilder={onClose}
              onSelectSlug={handleSelectSlug}
              onSelectEntry={setInspectedEntry}
            />
          )}
        </div>

        {inspectedEntry ? (
          <EntryDetailOverlay
            key={`${inspectedEntry.kind}-${inspectedEntry.slug}`}
            entry={inspectedEntry}
            onClose={() => setInspectedEntry(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
