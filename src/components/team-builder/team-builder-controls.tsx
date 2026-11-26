"use client";

import { Dices, RotateCcw, Shuffle, SlidersHorizontal, Sparkles, Unlock } from "lucide-react";
import { GENERATION_BY_ID, GENERATIONS } from "@/lib/generations";
import { toTitleCaseSlug } from "@/services/pokemon-mappers";
import type { GenerationId } from "@/types/pokemon";
import type { TeamBuilderMode, TeamBuilderOptions } from "@/types/team-builder";

interface TeamBuilderControlsProps {
  options: TeamBuilderOptions;
  lockedCount: number;
  eligiblePoolCount: number | null;
  isLoading: boolean;
  onModeChange: (mode: TeamBuilderMode) => void;
  onGenerationChange: (generation: GenerationId) => void;
  onOnlyNewChange: (onlyNew: boolean) => void;
  onIncludeSpecialChange: (includeSpecial: boolean) => void;
  onLimitOneStarterChange: (limitOneStarter: boolean) => void;
  onFixedStarterChange: (starterSlug: string | null) => void;
  onGenerateTeam: (incrementSeed?: boolean) => void;
  onUnlockAll: () => void;
  onResetAll: () => void;
}

export function TeamBuilderControls({
  options,
  lockedCount,
  eligiblePoolCount,
  isLoading,
  onModeChange,
  onGenerationChange,
  onOnlyNewChange,
  onIncludeSpecialChange,
  onLimitOneStarterChange,
  onFixedStarterChange,
  onGenerateTeam,
  onUnlockAll,
  onResetAll,
}: TeamBuilderControlsProps) {
  const genMeta = GENERATION_BY_ID.get(options.generation);
  const isRandomMode = options.mode === "random";

  const starterChoices = genMeta
    ? ([
        {
          roleLabel: "Grass",
          baseName: toTitleCaseSlug(genMeta.starterBaseSlugs.grass),
          finalName: toTitleCaseSlug(genMeta.starterFinalSlugs.grass),
          finalSlug: genMeta.starterFinalSlugs.grass,
          activeClass: "border-emerald-600 bg-emerald-600 text-white shadow-xs",
          idleClass: "border-emerald-300 bg-emerald-50/70 text-emerald-950 hover:bg-emerald-100",
        },
        {
          roleLabel: "Fire",
          baseName: toTitleCaseSlug(genMeta.starterBaseSlugs.fire),
          finalName: toTitleCaseSlug(genMeta.starterFinalSlugs.fire),
          finalSlug: genMeta.starterFinalSlugs.fire,
          activeClass: "border-orange-500 bg-orange-500 text-white shadow-xs",
          idleClass: "border-orange-300 bg-orange-50/70 text-orange-950 hover:bg-orange-100",
        },
        {
          roleLabel: "Water",
          baseName: toTitleCaseSlug(genMeta.starterBaseSlugs.water),
          finalName: toTitleCaseSlug(genMeta.starterFinalSlugs.water),
          finalSlug: genMeta.starterFinalSlugs.water,
          activeClass: "border-sky-500 bg-sky-500 text-white shadow-xs",
          idleClass: "border-sky-300 bg-sky-50/70 text-sky-950 hover:bg-sky-100",
        },
      ] as const)
    : [];

  return (
    <section
      aria-label="Configurações do Team Builder"
      className="overflow-hidden rounded-2xl border-2 border-zinc-300 bg-white shadow-sm"
    >
      {/* Classic Pokédex Dark Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-900 px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
          <SlidersHorizontal className="h-3.5 w-3.5 text-yellow-300" aria-hidden="true" />
          <span>Parâmetros da Montagem</span>
        </div>

        <div className="flex items-center gap-3 text-xs text-zinc-300">
          {eligiblePoolCount !== null ? (
            <span className="font-mono">
              {eligiblePoolCount} formas finais elegíveis na Gen {genMeta?.romanNumeral}
            </span>
          ) : null}
          {lockedCount > 0 ? (
            <span className="rounded-md bg-amber-400/20 px-2 py-0.5 font-bold text-amber-300">
              {lockedCount} {lockedCount === 1 ? "slot travado" : "slots travados"}
            </span>
          ) : null}
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        {/* Generation Mode Switcher: Optimized vs Truly Random */}
        <div className="space-y-2">
          <span className="block text-xs font-bold tracking-wide text-zinc-700 uppercase">
            Modo de Geração do Time
          </span>

          <div
            role="radiogroup"
            aria-label="Modo de geração do time"
            className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
          >
            <button
              type="button"
              role="radio"
              aria-checked={!isRandomMode}
              onClick={() => onModeChange("optimized")}
              className={
                !isRandomMode
                  ? "flex items-start gap-3 rounded-xl border-2 border-[var(--pokedex-red)] bg-red-50/70 px-4 py-3 text-left shadow-xs transition-all"
                  : "flex items-start gap-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 py-3 text-left transition-colors hover:border-zinc-300 hover:bg-white"
              }
            >
              <span
                className={
                  !isRandomMode
                    ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--pokedex-red)] text-white"
                    : "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-200 text-zinc-600"
                }
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-extrabold text-zinc-900">Time Otimizado</span>
                <span className="text-xs text-zinc-600">
                  Núcleo Water, Fire e Grass + 3 cobertura priorizando fraquezas, BST e equilíbrio
                  físico/especial.
                </span>
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={isRandomMode}
              onClick={() => onModeChange("random")}
              className={
                isRandomMode
                  ? "flex items-start gap-3 rounded-xl border-2 border-purple-600 bg-purple-50/70 px-4 py-3 text-left shadow-xs transition-all"
                  : "flex items-start gap-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-4 py-3 text-left transition-colors hover:border-zinc-300 hover:bg-white"
              }
            >
              <span
                className={
                  isRandomMode
                    ? "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-700 text-white"
                    : "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-200 text-zinc-600"
                }
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="flex flex-col">
                <span className="text-sm font-extrabold text-zinc-900">
                  Totalmente Aleatório (Random)
                </span>
                <span className="text-xs text-zinc-600">
                  Sorteia 6 Pokémon na forma final de forma 100% aleatória sem restrição de tipos
                  fixos.
                </span>
              </span>
            </button>
          </div>
        </div>

        {/* Generation + Checkboxes */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[18rem_1fr]">
          <div>
            <label
              htmlFor="tb-generation"
              className="mb-1.5 block text-xs font-bold tracking-wide text-zinc-700 uppercase"
            >
              Geração (1 a 9)
            </label>
            <select
              id="tb-generation"
              value={options.generation}
              onChange={(event) => onGenerationChange(Number(event.target.value) as GenerationId)}
              className="w-full rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm font-semibold text-zinc-900 focus:border-[var(--pokedex-blue)] focus:bg-white focus:outline-none"
            >
              {GENERATIONS.map((gen) => (
                <option key={gen.id} value={gen.id}>
                  {gen.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:self-end">
            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 transition-colors hover:border-zinc-300 hover:bg-white">
              <input
                type="checkbox"
                checked={options.limitOneStarter}
                onChange={(event) => onLimitOneStarterChange(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-[var(--pokedex-red)]"
              />
              <span className="flex flex-col">
                <span className="text-xs font-bold text-zinc-900">
                  Limitar a 1 inicial por time
                </span>
                <span className="text-[11px] text-zinc-500">
                  Evita combinar múltiplos iniciais no modo otimizado ou aleatório
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 transition-colors hover:border-zinc-300 hover:bg-white">
              <input
                type="checkbox"
                checked={options.onlyNewInGeneration}
                onChange={(event) => onOnlyNewChange(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-[var(--pokedex-red)]"
              />
              <span className="flex flex-col">
                <span className="text-xs font-bold text-zinc-900">
                  Apenas Pokémon novos da geração
                </span>
                <span className="text-[11px] text-zinc-500">
                  Restringe aos estreantes e formas regionais desta geração
                </span>
              </span>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-xl border-2 border-zinc-200 bg-zinc-50 px-3.5 py-2.5 transition-colors hover:border-zinc-300 hover:bg-white sm:col-span-2 lg:col-span-1">
              <input
                type="checkbox"
                checked={options.includeSpecial}
                onChange={(event) => onIncludeSpecialChange(event.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-[var(--pokedex-red)]"
              />
              <span className="flex flex-col">
                <span className="text-xs font-bold text-zinc-900">
                  Incluir Lendários, Míticos e Paradox
                </span>
                <span className="text-[11px] text-zinc-500">
                  Permite Pokémon especiais nas recomendações
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Fixed Starter Selector */}
        <div className="space-y-2">
          <span className="block text-xs font-bold tracking-wide text-zinc-700 uppercase">
            Fixar Inicial da Geração {genMeta?.romanNumeral} (opcional)
          </span>

          <div
            role="group"
            aria-label="Selecionar inicial fixo da geração"
            className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4"
          >
            <button
              type="button"
              onClick={() => onFixedStarterChange(null)}
              aria-pressed={options.fixedStarterSlug === null}
              className={
                options.fixedStarterSlug === null
                  ? "flex flex-col items-start rounded-xl border-2 border-zinc-900 bg-zinc-900 px-3.5 py-2.5 text-left text-white shadow-xs transition-all"
                  : "flex flex-col items-start rounded-xl border-2 border-zinc-200 bg-white px-3.5 py-2.5 text-left text-zinc-700 transition-colors hover:border-zinc-400"
              }
            >
              <span className="text-[10px] font-bold tracking-wide uppercase opacity-75">
                Automático
              </span>
              <span className="text-xs font-extrabold">Nenhum inicial fixado</span>
            </button>

            {starterChoices.map((starter) => {
              const isSelected = options.fixedStarterSlug === starter.finalSlug;
              return (
                <button
                  key={starter.finalSlug}
                  type="button"
                  onClick={() => onFixedStarterChange(isSelected ? null : starter.finalSlug)}
                  aria-pressed={isSelected}
                  className={`flex flex-col items-start rounded-xl border-2 px-3.5 py-2.5 text-left transition-all ${
                    isSelected ? starter.activeClass : starter.idleClass
                  }`}
                >
                  <span className="text-[10px] font-bold tracking-wide uppercase opacity-80">
                    {starter.roleLabel} • {starter.baseName}
                  </span>
                  <span className="text-xs font-extrabold">{starter.finalName}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
          <div className="flex flex-wrap items-center gap-2.5">
            {isRandomMode ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={() => onGenerateTeam(true)}
                className="inline-flex items-center gap-2 rounded-xl bg-purple-700 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-purple-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isLoading
                    ? "Sorteando time..."
                    : lockedCount > 0
                      ? "Sortear Slots Livres"
                      : "Sortear Time Aleatório"}
                </span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onGenerateTeam(false)}
                  className="inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition-colors hover:bg-[var(--pokedex-red-dark)] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {isLoading
                      ? "Calculando time..."
                      : lockedCount > 0
                        ? "Otimizar Slots Livres"
                        : "Gerar Time Otimizado"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => onGenerateTeam(true)}
                  className="inline-flex items-center gap-2 rounded-xl border-2 border-zinc-900 bg-zinc-900 px-4 py-2.5 text-sm font-bold text-yellow-300 transition-colors hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Dices className="h-4 w-4" aria-hidden="true" />
                  <span>Nova Variação</span>
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {lockedCount > 0 ? (
              <button
                type="button"
                disabled={isLoading}
                onClick={onUnlockAll}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition-colors hover:bg-amber-100"
              >
                <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Destravar Todos</span>
              </button>
            ) : null}

            <button
              type="button"
              disabled={isLoading}
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-bold text-zinc-700 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-700"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Limpar e Resetar</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
