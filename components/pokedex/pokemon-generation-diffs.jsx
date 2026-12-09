"use client";

import { useMemo, useState } from "react";
import { ArrowRightLeft, Info, Layers } from "lucide-react";
import { GENERATION_BY_ID } from "@/lib/generations";
import { prefetchEntryDetail } from "@/lib/use-pokemon-details";
import { AbilityAccordionList } from "@/components/pokedex/ability-accordion-list";
import { PokemonMovesPanel } from "@/components/pokedex/pokemon-moves-panel";
import { PokemonTypeBadge } from "@/components/pokemon-type-badge";

function areTypesEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((type, index) => type === b[index]);
}

function areAbilitiesEqual(a, b) {
  if (a.length !== b.length) {
    return false;
  }
  return a.every(
    (ability, index) => ability.slug === b[index].slug && ability.isHidden === b[index].isHidden,
  );
}

// Aba "Por Geração": mostra somente diferenças reais de jogo (tipos, abilities e golpes)
// sem exibir sprites antigos ou textos de história
export function PokemonGenerationDiffs({
  diffs,
  currentTypes,
  currentAbilities,
  initialGeneration = null,
  interactionMode = "modal",
  onGenerationChange = null,
  onSelectEntry = null,
}) {
  const defaultGen =
    (initialGeneration && diffs.some((entry) => entry.generation === initialGeneration)
      ? initialGeneration
      : diffs[diffs.length - 1]?.generation) ?? 9;
  const [selectedGen, setSelectedGen] = useState(defaultGen);
  const isInlineMode = interactionMode === "inline";

  const activeDiff = useMemo(
    () =>
      diffs.find((entry) => entry.generation === selectedGen) ?? diffs[diffs.length - 1] ?? null,
    [diffs, selectedGen],
  );

  // Marca em destaque as gerações onde o Pokémon tinha tipos ou abilities diferentes dos atuais
  const changedGenerations = useMemo(() => {
    const changed = new Set();
    for (const diff of diffs) {
      const typesChanged = !areTypesEqual(diff.types, currentTypes);
      const abilitiesChanged =
        diff.generation >= 3 && !areAbilitiesEqual(diff.abilities, currentAbilities);
      if (typesChanged || abilitiesChanged) {
        changed.add(diff.generation);
      }
    }
    return changed;
  }, [diffs, currentTypes, currentAbilities]);

  if (!activeDiff) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-sm text-zinc-600">
        Sem dados de gerações disponíveis para este Pokémon.
      </div>
    );
  }

  const activeMeta = GENERATION_BY_ID.get(activeDiff.generation);
  const typesDiffer = !areTypesEqual(activeDiff.types, currentTypes);
  const abilitiesDiffer =
    activeDiff.generation >= 3 && !areAbilitiesEqual(activeDiff.abilities, currentAbilities);

  const handleSelectGeneration = (generation) => {
    setSelectedGen(generation);
    onGenerationChange?.(generation);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[var(--pokedex-red)]" aria-hidden="true" />
          <h3 className="text-xs font-bold tracking-wider text-zinc-700 uppercase">
            Diferenças de Gameplay por Geração
          </h3>
        </div>

        <span className="text-xs text-zinc-500">
          {changedGenerations.size > 0
            ? "Gerações destacadas possuem mudanças de tipagem ou abilities"
            : "Tipagem e abilities consistentes nas gerações disponíveis"}
        </span>
      </div>

      <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Selecionar geração">
        {diffs.map((diff) => {
          const genMeta = GENERATION_BY_ID.get(diff.generation);
          const isSelected = diff.generation === activeDiff.generation;
          const hasDiff = changedGenerations.has(diff.generation);

          return (
            <button
              key={diff.generation}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectGeneration(diff.generation)}
              className={
                isSelected
                  ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--pokedex-red)] px-3 py-1.5 text-xs font-bold text-white shadow-xs"
                  : hasDiff
                    ? "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-900 hover:bg-amber-100"
                    : "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-700 hover:bg-zinc-100"
              }
            >
              <span>Gen {genMeta?.romanNumeral ?? diff.generation}</span>
              {hasDiff ? (
                <ArrowRightLeft
                  className={`h-3 w-3 ${isSelected ? "text-yellow-300" : "text-amber-600"}`}
                  aria-hidden="true"
                />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-2.5">
          <p className="text-sm font-extrabold text-zinc-900">
            {activeMeta?.label ?? `Geração ${activeDiff.generation}`}
          </p>
          <span className="font-mono text-xs font-semibold text-zinc-500">
            {activeDiff.moves.length} moves nativos nesta geração
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
                Tipagem na Geração
              </span>
              {typesDiffer ? (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  Diferente da atual
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {activeDiff.types.map((type) => (
                <PokemonTypeBadge key={type} type={type} size="md" />
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
                Abilities na Geração
              </span>
              {abilitiesDiffer ? (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">
                  Diferente da atual
                </span>
              ) : null}
            </div>

            {activeDiff.generation < 3 ? (
              <p className="text-xs text-zinc-500">
                Abilities foram introduzidas somente a partir da Geração III.
              </p>
            ) : activeDiff.abilities.length === 0 ? (
              <p className="text-xs text-zinc-500">Nenhuma ability registrada nesta geração.</p>
            ) : isInlineMode ? (
              <AbilityAccordionList
                key={`gen-abilities-${activeDiff.generation}`}
                abilities={activeDiff.abilities}
                compact
              />
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {activeDiff.abilities.map((ability) => (
                  <button
                    key={`${ability.slot}-${ability.slug}`}
                    type="button"
                    onClick={() =>
                      onSelectEntry?.({
                        kind: "ability",
                        slug: ability.slug,
                        name: ability.name,
                        isHidden: ability.isHidden,
                      })
                    }
                    onMouseEnter={() => prefetchEntryDetail("ability", ability.slug)}
                    onFocus={() => prefetchEntryDetail("ability", ability.slug)}
                    aria-label={`Ver detalhes da habilidade ${ability.name}`}
                    className={
                      ability.isHidden
                        ? "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-purple-300 bg-purple-50 px-2.5 py-1 text-xs font-semibold text-purple-900 transition-colors hover:border-purple-500 hover:bg-purple-100"
                        : "inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-100 px-2.5 py-1 text-xs font-semibold text-zinc-800 transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50 hover:text-[var(--pokedex-red)]"
                    }
                  >
                    <span>{ability.name}</span>
                    {ability.isHidden ? (
                      <span className="rounded bg-purple-200 px-1 text-[10px] font-bold text-purple-900">
                        Hidden
                      </span>
                    ) : null}
                    <Info className="h-3 w-3 opacity-60" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-2">
          <p className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
            Moves na Geração {activeMeta?.romanNumeral ?? activeDiff.generation}
          </p>

          {activeDiff.generation <= 3 ? (
            <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
              Nas Gerações I a III, a categoria dos golpes de dano era definida pelo tipo do golpe (
              <strong>Physical</strong>: Normal, Fighting, Flying, Poison, Ground, Rock, Bug, Ghost,
              Steel • <strong>Special</strong>: Fire, Water, Grass, Electric, Psychic, Ice, Dragon,
              Dark).
            </p>
          ) : null}

          <PokemonMovesPanel
            key={activeDiff.generation}
            moves={activeDiff.moves}
            interactionMode={interactionMode}
            onSelectMove={onSelectEntry}
            generationContext={activeDiff.generation}
            emptyMessage={`Nenhum move nativo catalogado na PokéAPI para a Geração ${activeMeta?.romanNumeral ?? activeDiff.generation}.`}
          />
        </div>
      </div>
    </div>
  );
}
