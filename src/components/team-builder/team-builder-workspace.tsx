"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, HardDrive, RefreshCw } from "lucide-react";
import { prefetchPokemonDetail } from "@/hooks/use-pokemon-detail";
import { useTeamBuilder } from "@/hooks/use-team-builder";
import { TeamAnalysisPanel } from "@/components/team-builder/team-analysis-panel";
import { TeamBuilderControls } from "@/components/team-builder/team-builder-controls";
import { TeamSlotCard } from "@/components/team-builder/team-slot-card";
import type { PokemonSummary } from "@/types/pokemon";

const PokemonDetailModal = dynamic(
  () =>
    import("@/components/pokedex/detail/pokemon-detail-modal").then(
      (mod) => mod.PokemonDetailModal,
    ),
  { ssr: false },
);

function TeamSlotsSkeleton() {
  return (
    <div
      aria-label="Gerando recomendações de time"
      aria-busy="true"
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border-2 border-zinc-200 bg-white shadow-sm"
        >
          <div className="h-9 animate-pulse bg-zinc-200" />
          <div className="space-y-3 p-4">
            <div className="h-5 w-32 animate-pulse rounded bg-zinc-200" />
            <div className="h-24 animate-pulse rounded-xl bg-zinc-100" />
            <div className="grid grid-cols-3 gap-1.5 pt-2">
              <div className="h-20 animate-pulse rounded-xl bg-zinc-100" />
              <div className="h-20 animate-pulse rounded-xl bg-zinc-100" />
              <div className="h-20 animate-pulse rounded-xl bg-zinc-100" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

export function TeamBuilderWorkspace() {
  const {
    options,
    slots,
    activeMembers,
    analysis,
    eligiblePoolCount,
    lockedCount,
    isLoading,
    error,
    restoredFromStorage,
    onModeChange,
    onGenerationChange,
    onOnlyNewChange,
    onIncludeSpecialChange,
    onLimitOneStarterChange,
    onFixedStarterChange,
    onGenerateTeam,
    onSelectRecommendation,
    onToggleLock,
    onUnlockAll,
    onResetAll,
  } = useTeamBuilder();

  const [inspectedSlug, setInspectedSlug] = useState<string | null>(null);
  const [inspectedSummary, setInspectedSummary] = useState<PokemonSummary | null>(null);

  const handleInspectPokemon = useCallback((pokemon: PokemonSummary) => {
    setInspectedSummary(pokemon);
    setInspectedSlug(pokemon.slug);
  }, []);

  const handleCloseModal = useCallback(() => {
    setInspectedSlug(null);
    setInspectedSummary(null);
  }, []);

  return (
    <div className="space-y-6">
      {/* Page Title & Persistence Badge */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
            Team Builder Estratégico
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Monte times equilibrados de 6 Pokémon na forma final (Water, Fire, Grass + 3 Cobertura)
            priorizando fraquezas, BST e equilíbrio físico/especial.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 self-start rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-zinc-700 shadow-xs sm:self-auto">
          <HardDrive className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
          <span>
            {restoredFromStorage
              ? "Time restaurado do navegador"
              : "Salvo automaticamente no localStorage"}
          </span>
        </div>
      </div>

      {/* Generation, Mode, Filters & Starter Options */}
      <TeamBuilderControls
        options={options}
        lockedCount={lockedCount}
        eligiblePoolCount={eligiblePoolCount}
        isLoading={isLoading}
        onModeChange={onModeChange}
        onGenerationChange={onGenerationChange}
        onOnlyNewChange={onOnlyNewChange}
        onIncludeSpecialChange={onIncludeSpecialChange}
        onLimitOneStarterChange={onLimitOneStarterChange}
        onFixedStarterChange={onFixedStarterChange}
        onGenerateTeam={onGenerateTeam}
        onUnlockAll={onUnlockAll}
        onResetAll={onResetAll}
      />

      {/* Error State */}
      {error ? (
        <div
          role="alert"
          className="flex flex-col items-center justify-center gap-3 rounded-2xl border-2 border-red-200 bg-red-50 p-8 text-center"
        >
          <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-red-900">Erro ao gerar time</h2>
            <p className="mt-1 text-sm text-red-700">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => onGenerateTeam(false)}
            className="inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--pokedex-red-dark)]"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>Tentar novamente</span>
          </button>
        </div>
      ) : null}

      {/* 6 Team Slots Grid */}
      {isLoading && slots.length === 0 ? (
        <TeamSlotsSkeleton />
      ) : slots.length > 0 ? (
        <section
          aria-label="Slots do time Pokémon"
          className={`grid grid-cols-1 gap-4 transition-opacity duration-200 md:grid-cols-2 xl:grid-cols-3 ${isLoading ? "opacity-60" : "opacity-100"}`}
        >
          {slots.map((slot) => (
            <TeamSlotCard
              key={slot.slotIndex}
              slot={slot}
              onSelectRecommendation={onSelectRecommendation}
              onToggleLock={onToggleLock}
              onInspectPokemon={handleInspectPokemon}
              onPrefetchPokemon={prefetchPokemonDetail}
            />
          ))}
        </section>
      ) : null}

      {/* Real-time Weakness & Coverage Analysis */}
      <TeamAnalysisPanel analysis={analysis} memberCount={activeMembers.length} />

      {/* Dynamically Loaded Pokémon Detail Modal */}
      {inspectedSlug ? (
        <PokemonDetailModal
          slug={inspectedSlug}
          initialSummary={inspectedSummary}
          onSelectSlug={setInspectedSlug}
          onClose={handleCloseModal}
        />
      ) : null}
    </div>
  );
}
