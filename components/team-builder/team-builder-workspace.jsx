"use client";

import { useCallback, useState } from "react";
import dynamic from "next/dynamic";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { prefetchPokemonDetail } from "@/lib/use-pokemon-details";
import { useTeamBuilder } from "@/lib/use-team-builder";
import { TeamAnalysisPanel } from "@/components/team-builder/team-analysis-panel";
import { TeamBuilderControls } from "@/components/team-builder/team-builder-controls";
import { TeamSlotCard } from "@/components/team-builder/team-slot-card";

// Carrega os modais sob demanda para manter a página do Team Builder leve
const PokemonDetailModal = dynamic(
  () => import("@/components/pokedex/pokemon-detail-modal").then((mod) => mod.PokemonDetailModal),
  { ssr: false },
);

const PokemonPickerModal = dynamic(
  () =>
    import("@/components/team-builder/pokemon-picker-modal").then((mod) => mod.PokemonPickerModal),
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

// Tela completa do Team Builder reunindo controles, os 6 slots, seletor manual, análise ao vivo e modal de detalhes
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
    onModeChange,
    onGenerationChange,
    onOnlyNewChange,
    onIncludeSpecialChange,
    onLimitOneStarterChange,
    onFixedStarterChange,
    onGenerateTeam,
    onSelectRecommendation,
    onAssignPokemonToSlot,
    onDiscardManualSlot,
    onToggleLock,
    onUnlockAll,
    onResetAll,
  } = useTeamBuilder();

  const [inspectedSlug, setInspectedSlug] = useState(null);
  const [inspectedSummary, setInspectedSummary] = useState(null);
  const [pickerSlotIndex, setPickerSlotIndex] = useState(null);

  const handleInspectPokemon = useCallback((pokemon) => {
    setInspectedSummary(pokemon);
    setInspectedSlug(pokemon.slug);
  }, []);

  const handleCloseModal = useCallback(() => {
    setInspectedSlug(null);
    setInspectedSummary(null);
  }, []);

  const handleOpenPicker = useCallback((slotIndex) => {
    setPickerSlotIndex(slotIndex);
  }, []);

  const handleClosePicker = useCallback(() => {
    setPickerSlotIndex(null);
  }, []);

  const handlePickPokemon = useCallback(
    (pokemon) => {
      if (pickerSlotIndex === null) {
        return;
      }
      onAssignPokemonToSlot(pickerSlotIndex, pokemon);
      setPickerSlotIndex(null);
    },
    [onAssignPokemonToSlot, pickerSlotIndex],
  );

  const pickerSlot =
    pickerSlotIndex !== null
      ? (slots.find((slot) => slot.slotIndex === pickerSlotIndex) ?? null)
      : null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-zinc-900 sm:text-3xl">
          Team Builder Estratégico
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Monte times equilibrados ou totalmente aleatórios de 6 Pokémon na forma final com seleção
          manual por slot e análise de fraquezas, BST e equilíbrio físico/especial em tempo real.
        </p>
      </div>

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
              generation={options.generation}
              onSelectRecommendation={onSelectRecommendation}
              onToggleLock={onToggleLock}
              onInspectPokemon={handleInspectPokemon}
              onPrefetchPokemon={prefetchPokemonDetail}
              onOpenPicker={handleOpenPicker}
              onDiscardManual={onDiscardManualSlot}
            />
          ))}
        </section>
      ) : null}

      <TeamAnalysisPanel analysis={analysis} memberCount={activeMembers.length} />

      {pickerSlot ? (
        <PokemonPickerModal
          key={`picker-${pickerSlot.slotIndex}-${options.generation}-${options.onlyNewInGeneration}-${options.includeSpecial}`}
          slot={pickerSlot}
          slots={slots}
          options={options}
          onPickPokemon={handlePickPokemon}
          onClose={handleClosePicker}
        />
      ) : null}

      {inspectedSlug ? (
        <PokemonDetailModal
          slug={inspectedSlug}
          initialSummary={inspectedSummary}
          initialGeneration={options.generation}
          teamSlots={slots}
          onAssignToTeamSlot={onAssignPokemonToSlot}
          onSelectSlug={setInspectedSlug}
          onClose={handleCloseModal}
        />
      ) : null}
    </div>
  );
}
