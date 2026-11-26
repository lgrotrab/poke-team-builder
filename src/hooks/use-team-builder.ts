"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analyzeTeam } from "@/lib/type-chart";
import {
  clearPersistedTeamState,
  loadPersistedTeamState,
  savePersistedTeamState,
} from "@/lib/team-storage";
import type { GenerateTeamResponse, LockedSlotRequest } from "@/services/team-builder-service";
import type { GenerationId, PokemonSummary } from "@/types/pokemon";
import type { TeamBuilderMode, TeamBuilderOptions, TeamSlotState } from "@/types/team-builder";

const DEFAULT_OPTIONS: TeamBuilderOptions = {
  mode: "optimized",
  generation: 9,
  onlyNewInGeneration: false,
  includeSpecial: false,
  limitOneStarter: true,
  fixedStarterSlug: null,
};

function buildLockedPayload(slots: readonly TeamSlotState[]): LockedSlotRequest[] {
  const locked: LockedSlotRequest[] = [];
  for (const slot of slots) {
    if (!slot.locked) {
      continue;
    }
    const active = slot.recommendations[slot.selectedIndex];
    if (!active) {
      continue;
    }
    locked.push({
      slotIndex: slot.slotIndex,
      slug: active.slug,
      recommendationSlugs: slot.recommendations.map((rec) => rec.slug),
      selectedIndex: slot.selectedIndex,
    });
  }
  return locked;
}

async function fetchGeneratedTeam(
  options: TeamBuilderOptions,
  lockedSlots: LockedSlotRequest[],
  variationSeed: number,
  signal: AbortSignal,
): Promise<GenerateTeamResponse> {
  const response = await fetch("/api/team-builder", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      options,
      lockedSlots,
      variationSeed,
    }),
    signal,
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null;
    throw new Error(payload?.error ?? "Não foi possível gerar um time estratégico no momento.");
  }

  return (await response.json()) as GenerateTeamResponse;
}

export function useTeamBuilder() {
  const [options, setOptions] = useState<TeamBuilderOptions>(DEFAULT_OPTIONS);
  const [slots, setSlots] = useState<TeamSlotState[]>([]);
  const [eligiblePoolCount, setEligiblePoolCount] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [restoredFromStorage, setRestoredFromStorage] = useState(false);

  const variationSeedRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const runGenerationFromEvent = useCallback(
    async (
      nextOptions: TeamBuilderOptions,
      currentSlots: readonly TeamSlotState[],
      optionsConfig?: { incrementSeed?: boolean; preserveLocks?: boolean },
    ) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (optionsConfig?.incrementSeed) {
        variationSeedRef.current += 1;
      } else {
        variationSeedRef.current = 0;
      }

      const lockedSlots =
        optionsConfig?.preserveLocks === false ? [] : buildLockedPayload(currentSlots);

      setIsLoading(true);
      setError(null);

      try {
        const result = await fetchGeneratedTeam(
          nextOptions,
          lockedSlots,
          variationSeedRef.current,
          controller.signal,
        );
        setSlots(result.slots);
        setEligiblePoolCount(result.eligiblePoolCount);
        setIsLoading(false);
        setRestoredFromStorage(false);
        savePersistedTeamState(nextOptions, result.slots);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error ? err.message : "Erro inesperado ao gerar o time. Tente novamente.",
        );
        setIsLoading(false);
      }
    },
    [],
  );

  // Hydrate persisted team from localStorage once on mount, or generate an initial team
  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    async function initialize() {
      const persisted = loadPersistedTeamState();

      if (persisted) {
        const allSlugs = Array.from(
          new Set(persisted.slots.flatMap((slot) => slot.recommendationSlugs)),
        );

        if (allSlugs.length > 0) {
          try {
            const response = await fetch(
              `/api/pokemon/batch?slugs=${encodeURIComponent(allSlugs.join(","))}`,
              { signal: controller.signal },
            );

            if (response.ok) {
              const { items } = (await response.json()) as {
                items: Record<string, PokemonSummary>;
              };
              const hydratedSlots: TeamSlotState[] = persisted.slots.map((savedSlot) => {
                const recommendations = savedSlot.recommendationSlugs
                  .map((slug) => items[slug])
                  .filter((pokemon): pokemon is PokemonSummary => pokemon !== undefined);

                const safeSelectedIndex =
                  savedSlot.selectedIndex < recommendations.length ? savedSlot.selectedIndex : 0;

                return {
                  slotIndex: savedSlot.slotIndex,
                  role: savedSlot.role,
                  locked: savedSlot.locked,
                  selectedIndex: safeSelectedIndex,
                  recommendations,
                };
              });

              if (hydratedSlots.every((slot) => slot.recommendations.length > 0)) {
                setOptions(persisted.options);
                setSlots(hydratedSlots);
                setRestoredFromStorage(true);
                setIsLoading(false);
                return;
              }
            }
          } catch (err: unknown) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
          }
        }
      }

      const initialOptions = persisted?.options ?? DEFAULT_OPTIONS;
      try {
        const result = await fetchGeneratedTeam(initialOptions, [], 0, controller.signal);
        setOptions(initialOptions);
        setSlots(result.slots);
        setEligiblePoolCount(result.eligiblePoolCount);
        setIsLoading(false);
        setRestoredFromStorage(false);
        savePersistedTeamState(initialOptions, result.slots);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível carregar um time inicial. Tente novamente.",
        );
        setIsLoading(false);
      }
    }

    void initialize();
    return () => controller.abort();
  }, []);

  // Real-time derived team analysis (recomputes instantly when clicking any recommendation)
  const activeMembers = useMemo(
    () =>
      slots
        .map((slot) => slot.recommendations[slot.selectedIndex])
        .filter((pokemon): pokemon is PokemonSummary => pokemon !== undefined),
    [slots],
  );

  const analysis = useMemo(() => analyzeTeam(activeMembers), [activeMembers]);

  const lockedCount = useMemo(() => slots.filter((slot) => slot.locked).length, [slots]);

  const handleModeChange = useCallback((mode: TeamBuilderMode) => {
    setOptions((prev) => ({
      ...prev,
      mode,
    }));
  }, []);

  const handleGenerationChange = useCallback((generation: GenerationId) => {
    setOptions((prev) => ({
      ...prev,
      generation,
      fixedStarterSlug: null,
    }));
  }, []);

  const handleOnlyNewChange = useCallback((onlyNewInGeneration: boolean) => {
    setOptions((prev) => ({ ...prev, onlyNewInGeneration }));
  }, []);

  const handleIncludeSpecialChange = useCallback((includeSpecial: boolean) => {
    setOptions((prev) => ({ ...prev, includeSpecial }));
  }, []);

  const handleLimitOneStarterChange = useCallback((limitOneStarter: boolean) => {
    setOptions((prev) => ({ ...prev, limitOneStarter }));
  }, []);

  const handleFixedStarterChange = useCallback((fixedStarterSlug: string | null) => {
    setOptions((prev) => ({ ...prev, fixedStarterSlug }));
  }, []);

  const handleGenerateTeam = useCallback(
    (incrementSeed = false) => {
      void runGenerationFromEvent(options, slots, {
        incrementSeed,
        preserveLocks: true,
      });
    },
    [options, runGenerationFromEvent, slots],
  );

  const handleSelectRecommendation = useCallback(
    (slotIndex: number, recIndex: number) => {
      setSlots((previous) => {
        const next = previous.map((slot) => {
          if (slot.slotIndex !== slotIndex) {
            return slot;
          }
          if (recIndex < 0 || recIndex >= slot.recommendations.length) {
            return slot;
          }
          return { ...slot, selectedIndex: recIndex };
        });
        savePersistedTeamState(options, next);
        return next;
      });
    },
    [options],
  );

  const handleToggleLock = useCallback(
    (slotIndex: number) => {
      setSlots((previous) => {
        const next = previous.map((slot) =>
          slot.slotIndex === slotIndex ? { ...slot, locked: !slot.locked } : slot,
        );
        savePersistedTeamState(options, next);
        return next;
      });
    },
    [options],
  );

  const handleUnlockAll = useCallback(() => {
    setSlots((previous) => {
      const next = previous.map((slot) => ({ ...slot, locked: false }));
      savePersistedTeamState(options, next);
      return next;
    });
  }, [options]);

  const handleResetAll = useCallback(() => {
    clearPersistedTeamState();
    setOptions(DEFAULT_OPTIONS);
    void runGenerationFromEvent(DEFAULT_OPTIONS, [], {
      incrementSeed: false,
      preserveLocks: false,
    });
  }, [runGenerationFromEvent]);

  return {
    options,
    slots,
    activeMembers,
    analysis,
    eligiblePoolCount,
    lockedCount,
    isLoading,
    error,
    restoredFromStorage,
    onModeChange: handleModeChange,
    onGenerationChange: handleGenerationChange,
    onOnlyNewChange: handleOnlyNewChange,
    onIncludeSpecialChange: handleIncludeSpecialChange,
    onLimitOneStarterChange: handleLimitOneStarterChange,
    onFixedStarterChange: handleFixedStarterChange,
    onGenerateTeam: handleGenerateTeam,
    onSelectRecommendation: handleSelectRecommendation,
    onToggleLock: handleToggleLock,
    onUnlockAll: handleUnlockAll,
    onResetAll: handleResetAll,
  };
}
