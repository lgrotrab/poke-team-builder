"use client";

import { Info, Sparkles, Swords, X } from "lucide-react";
import { useEntryDetail } from "@/lib/use-pokemon-details";
import {
  AbilityDetailBody,
  EntryDetailErrorState,
  EntryDetailSkeleton,
  MoveDetailBody,
} from "@/components/pokedex/entry-detail-content";

// Painel sobreposto dentro do modal rápido do Team Builder para inspecionar um move ou habilidade
export function EntryDetailOverlay({ entry, onClose }) {
  const { detail, isLoading, error, retry } = useEntryDetail(entry.kind, entry.slug);

  const isAbility = entry.kind === "ability";
  const HeaderIcon = isAbility ? Sparkles : Swords;
  const headerTitle = detail?.name ?? entry.name;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-zinc-950/60 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-detail-overlay-title"
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-yellow-300/15 text-yellow-300">
              <HeaderIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                {isAbility ? "Detalhes da Habilidade" : "Detalhes do Move"}
              </span>
              <h3
                id="entry-detail-overlay-title"
                className="truncate text-base font-extrabold tracking-tight text-white"
              >
                {headerTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAbility ? "Fechar detalhes da habilidade" : "Fechar detalhes do move"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 transition-colors hover:bg-zinc-700 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {error ? (
            <EntryDetailErrorState error={error} onRetry={retry} />
          ) : isLoading || !detail ? (
            <EntryDetailSkeleton />
          ) : isAbility ? (
            <AbilityDetailBody detail={detail} entry={entry} />
          ) : (
            <MoveDetailBody detail={detail} entry={entry} />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3 w-3" aria-hidden="true" />
            <span>Pressione Esc ou clique fora para voltar</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-zinc-700 hover:text-[var(--pokedex-red)]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
