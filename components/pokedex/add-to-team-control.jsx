"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, Lock, PlusCircle, Repeat } from "lucide-react";
import { toTitleCaseSlug } from "@/lib/pokemon-mappers";
import {
  assignPokemonToStoredTeam,
  getEmptyStoredTeamSnapshot,
  getStoredTeamSnapshot,
  pickRecommendedSlotIndex,
  subscribeStoredTeam,
} from "@/lib/team-storage";

const noopSubscribe = () => () => {};

const SLOT_ROLE_LABELS = {
  water: "Water",
  fire: "Fire",
  grass: "Grass",
  coverage: "Cobertura",
  random: "Aleatório",
};

function buildSnapshotFromLiveSlots(teamSlots) {
  return {
    hasFullTeam: true,
    slots: teamSlots.map((slot) => {
      const active = slot.recommendations[slot.selectedIndex] ?? null;
      return {
        slotIndex: slot.slotIndex,
        role: slot.role,
        locked: slot.locked,
        isManual: Boolean(slot.isManual),
        activeSlug: active?.slug ?? null,
        activeDisplayName: active?.displayName ?? null,
        activeDexNumber: active?.nationalDexNumber ?? null,
      };
    }),
  };
}

// Ação "Adicionar ao Time" dentro do modal de detalhes: conecta a Pokédex ao Team Builder
export function AddToTeamControl({
  detail,
  teamSlots = null,
  onAssignToTeamSlot = null,
  onNavigateToTeamBuilder,
}) {
  const isLiveTeamBuilder = Boolean(teamSlots && onAssignToTeamSlot);
  // Usa useSyncExternalStore para manter o HTML do servidor igual à hidratação e sincronizar com o localStorage no cliente
  const storedSnapshot = useSyncExternalStore(
    isLiveTeamBuilder ? noopSubscribe : subscribeStoredTeam,
    isLiveTeamBuilder ? getEmptyStoredTeamSnapshot : getStoredTeamSnapshot,
    getEmptyStoredTeamSnapshot,
  );
  const [isChoosingSlot, setIsChoosingSlot] = useState(false);
  const [feedbackSlotIndex, setFeedbackSlotIndex] = useState(null);

  const snapshot = isLiveTeamBuilder ? buildSnapshotFromLiveSlots(teamSlots) : storedSnapshot;

  const existingSlot =
    snapshot.slots.find(
      (slot) =>
        slot.activeSlug === detail.slug ||
        (slot.activeDexNumber !== undefined &&
          slot.activeDexNumber !== null &&
          slot.activeDexNumber === detail.nationalDexNumber),
    ) ?? null;

  const hasEmptySlot = snapshot.slots.some((slot) => slot.activeSlug === null);
  const occupiedIndices = new Set(
    snapshot.slots.filter((slot) => slot.activeSlug !== null).map((slot) => slot.slotIndex),
  );
  const recommendedSlotIndex = pickRecommendedSlotIndex(detail.types, occupiedIndices);

  const handleAssignSlot = (slotIndex) => {
    if (isLiveTeamBuilder) {
      onAssignToTeamSlot(slotIndex, detail);
      setFeedbackSlotIndex(slotIndex);
      setIsChoosingSlot(false);
      return;
    }

    const result = assignPokemonToStoredTeam(detail, slotIndex);
    setFeedbackSlotIndex(result.slotIndex);
    setIsChoosingSlot(false);
  };

  const handlePrimaryAddClick = () => {
    // Se ainda não existe time completo salvo e há slot livre, adiciona em 1 clique no slot ideal
    if (!isLiveTeamBuilder && !snapshot.hasFullTeam && hasEmptySlot) {
      handleAssignSlot(recommendedSlotIndex);
      return;
    }
    setIsChoosingSlot((prev) => !prev);
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {existingSlot ? (
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
            <span>
              {feedbackSlotIndex === existingSlot.slotIndex
                ? `Adicionado ao Slot ${existingSlot.slotIndex + 1} do time!`
                : `No seu time • Slot ${existingSlot.slotIndex + 1}`}
            </span>
          </div>
        ) : (
          <span className="text-xs font-bold text-zinc-700">
            Leve {detail.displayName} direto para o seu time
          </span>
        )}

        <div className="flex flex-wrap items-center gap-2">
          {existingSlot ? (
            <button
              type="button"
              onClick={() => setIsChoosingSlot((prev) => !prev)}
              aria-expanded={isChoosingSlot}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-700 transition-colors hover:border-zinc-400 hover:bg-zinc-100"
            >
              <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isChoosingSlot ? "Cancelar" : "Trocar slot"}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handlePrimaryAddClick}
              aria-expanded={isChoosingSlot}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--pokedex-red)] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-xs transition-colors hover:bg-[var(--pokedex-red-dark)]"
            >
              <PlusCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isChoosingSlot ? "Fechar slots" : "Adicionar ao Time"}</span>
            </button>
          )}

          {!isLiveTeamBuilder && existingSlot ? (
            <Link
              href="/team-builder"
              onClick={onNavigateToTeamBuilder}
              className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-bold text-yellow-300 transition-colors hover:bg-zinc-800"
            >
              <span>Abrir Team Builder</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Grade rápida de 6 slots para escolher onde colocar ou substituir o Pokémon */}
      {isChoosingSlot ? (
        <div className="space-y-2 border-t border-zinc-200 pt-2.5">
          <p className="text-[11px] font-semibold text-zinc-600">
            Escolha em qual slot do time colocar {detail.displayName} (o slot ficará travado):
          </p>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {snapshot.slots.map((slot) => {
              const isSameSlot = existingSlot?.slotIndex === slot.slotIndex;
              const isSuggested = !existingSlot && slot.slotIndex === recommendedSlotIndex;
              const occupantLabel = slot.activeDisplayName
                ? slot.activeDisplayName
                : slot.activeSlug
                  ? toTitleCaseSlug(slot.activeSlug)
                  : "Slot livre";
              const roleLabel = slot.isManual
                ? "Seleção manual"
                : (SLOT_ROLE_LABELS[slot.role] ?? "Cobertura");

              return (
                <button
                  key={slot.slotIndex}
                  type="button"
                  disabled={isSameSlot}
                  onClick={() => handleAssignSlot(slot.slotIndex)}
                  className={
                    isSameSlot
                      ? "flex cursor-default flex-col items-start rounded-xl border-2 border-emerald-500 bg-emerald-50 px-2.5 py-2 text-left"
                      : isSuggested
                        ? "flex cursor-pointer flex-col items-start rounded-xl border-2 border-[var(--pokedex-blue)] bg-sky-50/70 px-2.5 py-2 text-left transition-colors hover:bg-sky-100/70"
                        : "flex cursor-pointer flex-col items-start rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-left transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50/40"
                  }
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-[10px] font-extrabold tracking-wide text-zinc-500 uppercase">
                      Slot {slot.slotIndex + 1} • {roleLabel}
                    </span>
                    {slot.locked ? (
                      <Lock className="h-3 w-3 shrink-0 text-amber-600" aria-hidden="true" />
                    ) : null}
                  </div>
                  <span className="mt-0.5 w-full truncate text-xs font-bold text-zinc-900">
                    {occupantLabel}
                  </span>
                  {isSameSlot ? (
                    <span className="text-[10px] font-bold text-emerald-700">Posição atual</span>
                  ) : isSuggested ? (
                    <span className="text-[10px] font-bold text-[var(--pokedex-blue)]">
                      Sugerido
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
