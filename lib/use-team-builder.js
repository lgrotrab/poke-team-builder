"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearPersistedTeamState,
  loadPendingTeamEntries,
  loadPersistedTeamState,
  savePersistedTeamState,
} from "@/lib/team-storage";
import { analyzeTeam } from "@/lib/type-chart";

// Configurações padrão quando o usuário abre o Team Builder pela primeira vez
const DEFAULT_OPTIONS = {
  mode: "optimized",
  generation: 9,
  onlyNewInGeneration: false,
  includeSpecial: false,
  limitOneStarter: true,
  fixedStarterSlug: null,
};

// Reúne apenas os slots travados para avisar ao servidor quais Pokémon não devem mudar
function buildLockedPayload(slots) {
  const locked = [];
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
      isManual: Boolean(slot.isManual),
    });
  }
  return locked;
}

// Envia as opções escolhidas ao servidor para gerar um novo time
async function fetchGeneratedTeam(options, lockedSlots, variationSeed, signal) {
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
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error ?? "Não foi possível gerar um time estratégico no momento.");
  }

  return await response.json();
}

// Controla todo o estado do Team Builder: opções, slots, travas, salvamento e análise ao vivo
export function useTeamBuilder() {
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const [slots, setSlots] = useState([]);
  const [eligiblePoolCount, setEligiblePoolCount] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [restoredFromStorage, setRestoredFromStorage] = useState(false);

  const variationSeedRef = useRef(0);
  const abortControllerRef = useRef(null);

  const runGenerationFromEvent = useCallback(async (nextOptions, currentSlots, optionsConfig) => {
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
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      setError(
        err instanceof Error ? err.message : "Erro inesperado ao gerar o time. Tente novamente.",
      );
      setIsLoading(false);
    }
  }, []);

  // Ao abrir a página, tenta restaurar o time salvo no navegador; se não houver, gera o primeiro time
  useEffect(() => {
    const controller = new AbortController();
    abortControllerRef.current = controller;

    async function initialize() {
      const persisted = loadPersistedTeamState();

      if (persisted) {
        const allSlugs = Array.from(
          new Set(
            persisted.slots.flatMap((slot) => [
              ...slot.recommendationSlugs,
              ...(slot.previousRecommendationSlugs ?? []),
            ]),
          ),
        );

        if (allSlugs.length > 0) {
          try {
            const response = await fetch(
              `/api/pokemon/batch?slugs=${encodeURIComponent(allSlugs.join(","))}`,
              { signal: controller.signal },
            );

            if (response.ok) {
              const { items } = await response.json();
              const hydratedSlots = persisted.slots.map((savedSlot) => {
                const recommendations = savedSlot.recommendationSlugs
                  .map((slug) => items[slug])
                  .filter(Boolean);

                const previousRecommendations = (savedSlot.previousRecommendationSlugs ?? [])
                  .map((slug) => items[slug])
                  .filter(Boolean);

                const safeSelectedIndex =
                  savedSlot.selectedIndex < recommendations.length ? savedSlot.selectedIndex : 0;

                const safePreviousSelectedIndex =
                  typeof savedSlot.previousSelectedIndex === "number" &&
                  savedSlot.previousSelectedIndex < previousRecommendations.length
                    ? savedSlot.previousSelectedIndex
                    : 0;

                const isManual = Boolean(savedSlot.isManual);

                return {
                  slotIndex: savedSlot.slotIndex,
                  role: savedSlot.role,
                  locked: savedSlot.locked,
                  isManual,
                  selectedIndex: safeSelectedIndex,
                  recommendations,
                  ...(isManual && previousRecommendations.length > 0
                    ? {
                        previousRecommendations,
                        previousSelectedIndex: safePreviousSelectedIndex,
                      }
                    : {}),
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
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") {
              return;
            }
          }
        }
      }

      const initialOptions = persisted?.options ?? DEFAULT_OPTIONS;
      const pendingEntries = loadPendingTeamEntries();
      const pendingLockedSlots = pendingEntries.map((entry) => ({
        slotIndex: entry.slotIndex,
        slug: entry.slug,
        recommendationSlugs: [entry.slug],
        selectedIndex: 0,
        isManual: true,
      }));

      try {
        const result = await fetchGeneratedTeam(
          initialOptions,
          pendingLockedSlots,
          0,
          controller.signal,
        );
        setOptions(initialOptions);
        setSlots(result.slots);
        setEligiblePoolCount(result.eligiblePoolCount);
        setIsLoading(false);
        setRestoredFromStorage(false);
        savePersistedTeamState(initialOptions, result.slots);
      } catch (err) {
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

  // Recalcula a lista de titulares e a análise de fraquezas na hora sempre que uma opção muda
  const activeMembers = useMemo(
    () => slots.map((slot) => slot.recommendations[slot.selectedIndex]).filter(Boolean),
    [slots],
  );

  const analysis = useMemo(() => analyzeTeam(activeMembers), [activeMembers]);
  const lockedCount = useMemo(() => slots.filter((slot) => slot.locked).length, [slots]);

  const handleModeChange = useCallback((mode) => {
    setOptions((prev) => ({ ...prev, mode }));
  }, []);

  const handleGenerationChange = useCallback((generation) => {
    // Limpa o inicial fixo ao trocar de geração porque cada geração tem seus próprios 3 iniciais
    setOptions((prev) => ({ ...prev, generation, fixedStarterSlug: null }));
  }, []);

  const handleOnlyNewChange = useCallback((onlyNewInGeneration) => {
    setOptions((prev) => ({ ...prev, onlyNewInGeneration }));
  }, []);

  const handleIncludeSpecialChange = useCallback((includeSpecial) => {
    setOptions((prev) => ({ ...prev, includeSpecial }));
  }, []);

  const handleLimitOneStarterChange = useCallback((limitOneStarter) => {
    setOptions((prev) => ({ ...prev, limitOneStarter }));
  }, []);

  const handleFixedStarterChange = useCallback((fixedStarterSlug) => {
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
    (slotIndex, recIndex) => {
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

  // Coloca um Pokémon escolhido manualmente em um slot específico, travando o slot e evitando duplicatas
  const handleAssignPokemonToSlot = useCallback(
    (slotIndex, rawPokemon) => {
      if (!rawPokemon || slotIndex < 0 || slotIndex >= 6) {
        return;
      }

      const pokemon = {
        id: rawPokemon.id,
        slug: rawPokemon.slug,
        speciesSlug: rawPokemon.speciesSlug,
        displayName: rawPokemon.displayName,
        nationalDexNumber: rawPokemon.nationalDexNumber,
        introducedGeneration: rawPokemon.introducedGeneration,
        regionalForm: rawPokemon.regionalForm ?? null,
        types: rawPokemon.types,
        stats: rawPokemon.stats,
        bst: rawPokemon.bst,
        spriteUrl: rawPokemon.spriteUrl,
        fallbackSpriteUrl: rawPokemon.fallbackSpriteUrl,
      };

      setSlots((previous) => {
        const targetSlot = previous.find((slot) => slot.slotIndex === slotIndex);
        if (!targetSlot) {
          return previous;
        }

        const previousTargetActive = targetSlot.recommendations[targetSlot.selectedIndex] ?? null;
        const existingOtherSlot = previous.find((slot) => {
          if (slot.slotIndex === slotIndex) {
            return false;
          }
          const active = slot.recommendations[slot.selectedIndex];
          return (
            active &&
            (active.slug === pokemon.slug || active.nationalDexNumber === pokemon.nationalDexNumber)
          );
        });

        const next = previous.map((slot) => {
          if (slot.slotIndex === slotIndex) {
            const previousRecommendations = slot.isManual
              ? (slot.previousRecommendations ?? [])
              : slot.recommendations;
            const previousSelectedIndex = slot.isManual
              ? (slot.previousSelectedIndex ?? 0)
              : slot.selectedIndex;

            return {
              ...slot,
              isManual: true,
              locked: true,
              selectedIndex: 0,
              recommendations: [pokemon],
              previousRecommendations,
              previousSelectedIndex,
            };
          }

          // Se o Pokémon já estava ativo em outro slot, faz a troca para não repetir espécie no time
          if (existingOtherSlot && slot.slotIndex === existingOtherSlot.slotIndex) {
            if (previousTargetActive && previousTargetActive.slug !== pokemon.slug) {
              const remainingRecs = slot.recommendations.filter(
                (rec) =>
                  rec.slug !== pokemon.slug &&
                  rec.slug !== previousTargetActive.slug &&
                  rec.nationalDexNumber !== previousTargetActive.nationalDexNumber,
              );
              return {
                ...slot,
                selectedIndex: 0,
                recommendations: slot.isManual
                  ? [previousTargetActive]
                  : [previousTargetActive, ...remainingRecs].slice(0, 3),
              };
            }
          }

          return slot;
        });

        savePersistedTeamState(options, next);
        return next;
      });
    },
    [options],
  );

  // Descarta a seleção manual de um slot e volta ao modelo automático anterior (ou recalcula só esse slot)
  const handleDiscardManualSlot = useCallback(
    async (slotIndex) => {
      const targetSlot = slots.find((slot) => slot.slotIndex === slotIndex);
      if (!targetSlot || !targetSlot.isManual) {
        return;
      }

      const otherActiveSlugs = new Set();
      const otherActiveSpecies = new Set();
      for (const slot of slots) {
        if (slot.slotIndex === slotIndex) {
          continue;
        }
        const active = slot.recommendations[slot.selectedIndex];
        if (active) {
          otherActiveSlugs.add(active.slug);
          otherActiveSpecies.add(active.nationalDexNumber);
        }
      }

      const previousRecs = Array.isArray(targetSlot.previousRecommendations)
        ? targetSlot.previousRecommendations
        : [];
      const safePreviousIndex =
        typeof targetSlot.previousSelectedIndex === "number" &&
        targetSlot.previousSelectedIndex >= 0 &&
        targetSlot.previousSelectedIndex < previousRecs.length
          ? targetSlot.previousSelectedIndex
          : 0;
      const canRestoreDirectly =
        previousRecs.length > 0 &&
        previousRecs.every(
          (rec) =>
            !otherActiveSlugs.has(rec.slug) && !otherActiveSpecies.has(rec.nationalDexNumber),
        );

      if (canRestoreDirectly) {
        setSlots((previous) => {
          const next = previous.map((slot) => {
            if (slot.slotIndex !== slotIndex) {
              return slot;
            }
            return {
              slotIndex: slot.slotIndex,
              role: slot.role,
              isManual: false,
              locked: false,
              selectedIndex: safePreviousIndex,
              recommendations: previousRecs,
            };
          });
          savePersistedTeamState(options, next);
          return next;
        });
        return;
      }

      // Se não houver recomendações anteriores válidas, recalcula apenas este slot mantendo os outros 5
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const temporaryLockedSlots = [];
      for (const slot of slots) {
        if (slot.slotIndex === slotIndex) {
          continue;
        }
        const active = slot.recommendations[slot.selectedIndex];
        if (!active) {
          continue;
        }
        temporaryLockedSlots.push({
          slotIndex: slot.slotIndex,
          slug: active.slug,
          recommendationSlugs: slot.recommendations.map((rec) => rec.slug),
          selectedIndex: slot.selectedIndex,
          isManual: Boolean(slot.isManual),
        });
      }

      setIsLoading(true);
      setError(null);

      try {
        const result = await fetchGeneratedTeam(
          options,
          temporaryLockedSlots,
          variationSeedRef.current,
          controller.signal,
        );
        const regeneratedSlot = result.slots.find((slot) => slot.slotIndex === slotIndex);
        if (regeneratedSlot) {
          setSlots((previous) => {
            const next = previous.map((slot) =>
              slot.slotIndex === slotIndex
                ? { ...regeneratedSlot, isManual: false, locked: false }
                : slot,
            );
            savePersistedTeamState(options, next);
            return next;
          });
        }
        setEligiblePoolCount(result.eligiblePoolCount);
        setIsLoading(false);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") {
          return;
        }
        setError(
          err instanceof Error
            ? err.message
            : "Não foi possível restaurar o slot no momento. Tente novamente.",
        );
        setIsLoading(false);
      }
    },
    [options, slots],
  );

  const handleToggleLock = useCallback(
    (slotIndex) => {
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
    onAssignPokemonToSlot: handleAssignPokemonToSlot,
    onDiscardManualSlot: handleDiscardManualSlot,
    onToggleLock: handleToggleLock,
    onUnlockAll: handleUnlockAll,
    onResetAll: handleResetAll,
  };
}
