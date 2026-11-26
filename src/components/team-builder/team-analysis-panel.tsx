"use client";

import { Activity, AlertTriangle, CheckCircle2, Shield, Swords } from "lucide-react";
import { POKEMON_TYPE_STYLES } from "@/lib/pokemon-styles";
import { PokemonTypeBadge } from "@/components/pokedex/pokemon-type-badge";
import { POKEMON_TYPES } from "@/types/pokemon";
import type { TeamAnalysis } from "@/types/team-builder";

interface TeamAnalysisPanelProps {
  analysis: TeamAnalysis;
  memberCount: number;
}

export function TeamAnalysisPanel({ analysis, memberCount }: TeamAnalysisPanelProps) {
  if (memberCount === 0) {
    return null;
  }

  const offensiveSet = new Set(analysis.offensiveCoverage);
  const uncoveredSet = new Set(analysis.uncoveredWeaknesses);

  const bstLabel =
    analysis.averageBst >= 540
      ? "Elite"
      : analysis.averageBst >= 500
        ? "Muito Forte"
        : "Equilibrado";

  return (
    <section
      aria-label="Análise estratégica do time em tempo real"
      className="overflow-hidden rounded-2xl border-2 border-zinc-300 bg-white shadow-sm"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-900 px-4 py-2.5 text-white">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
          <Activity className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>Análise de Fraquezas e Cobertura em Tempo Real</span>
        </div>
        <span className="text-xs text-zinc-400">
          Atualiza instantaneamente ao trocar qualquer recomendação
        </span>
      </div>

      <div className="space-y-6 p-4 sm:p-5">
        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
              BST Médio do Time
            </span>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono text-2xl font-extrabold text-zinc-900">
                {analysis.averageBst}
              </span>
              <span className="rounded-md bg-zinc-900 px-2 py-0.5 text-[10px] font-bold text-yellow-300 uppercase">
                {bstLabel}
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
              Balanço Físico / Especial
            </span>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs font-bold">
              <span className="rounded-md bg-orange-100 px-2 py-0.5 text-orange-900">
                {analysis.physicalCount} Fís.
              </span>
              <span className="rounded-md bg-indigo-100 px-2 py-0.5 text-indigo-900">
                {analysis.specialCount} Esp.
              </span>
              <span className="rounded-md bg-teal-100 px-2 py-0.5 text-teal-900">
                {analysis.mixedCount} Misto
              </span>
            </div>
          </div>

          <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5">
            <span className="text-[11px] font-bold tracking-wide text-zinc-500 uppercase">
              Cobertura Ofensiva STAB
            </span>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-extrabold text-sky-700">
                {analysis.offensiveCoverage.length}
              </span>
              <span className="text-xs font-semibold text-zinc-500">
                / {POKEMON_TYPES.length} tipos
              </span>
            </div>
          </div>

          <div
            className={
              analysis.uncoveredWeaknesses.length === 0
                ? "rounded-xl border border-emerald-300 bg-emerald-50 p-3.5"
                : "rounded-xl border border-red-300 bg-red-50 p-3.5"
            }
          >
            <span className="text-[11px] font-bold tracking-wide text-zinc-600 uppercase">
              Fraquezas Descobertas
            </span>
            <div className="mt-1 flex items-center gap-2">
              {analysis.uncoveredWeaknesses.length === 0 ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-emerald-600" aria-hidden="true" />
                  <span className="text-sm font-extrabold text-emerald-900">Todas cobertas!</span>
                </>
              ) : (
                <>
                  <AlertTriangle className="h-5 w-5 text-red-600" aria-hidden="true" />
                  <span className="font-mono text-2xl font-extrabold text-red-700">
                    {analysis.uncoveredWeaknesses.length}
                  </span>
                  <span className="text-xs font-semibold text-red-700">
                    {analysis.uncoveredWeaknesses.length === 1 ? "tipo exposto" : "tipos expostos"}
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Uncovered Weaknesses Alert Strip */}
        {analysis.uncoveredWeaknesses.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-red-200 bg-red-50/80 px-4 py-3">
            <span className="text-xs font-bold text-red-900">
              Atenção — fraquezas sem resistência suficiente:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {analysis.uncoveredWeaknesses.map((type) => (
                <PokemonTypeBadge key={type} type={type} />
              ))}
            </div>
          </div>
        ) : null}

        {/* Defensive Matrix (18 Types) */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Shield className="h-4 w-4 text-[var(--pokedex-red)]" aria-hidden="true" />
              <h3 className="text-xs font-bold tracking-wider text-zinc-700 uppercase">
                Matriz Defensiva Contra Cada Tipo
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500">
              Fracos (2×/4×) • Resistentes (½×/¼×) • Imunes (0×)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-6">
            {analysis.defensiveMatrix.map((row) => {
              const isCritical = uncoveredSet.has(row.type);
              const isWellCovered =
                !isCritical && row.resistCount + row.immuneCount > row.weakCount;

              const cardClass = isCritical
                ? "border-red-300 bg-red-50/70"
                : isWellCovered
                  ? "border-emerald-200 bg-emerald-50/50"
                  : "border-zinc-200 bg-zinc-50/70";

              return (
                <div
                  key={row.type}
                  className={`flex flex-col gap-1.5 rounded-xl border p-2.5 ${cardClass}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <PokemonTypeBadge type={row.type} />
                    {isCritical ? (
                      <span className="text-[10px] font-extrabold text-red-700">!</span>
                    ) : null}
                  </div>

                  <div className="grid grid-cols-3 gap-1 pt-0.5 text-center font-mono text-[10px]">
                    <div className="rounded bg-white/80 py-0.5" title="Fracos">
                      <span className="block text-[9px] text-zinc-400">FRQ</span>
                      <span
                        className={
                          row.weakCount >= 2
                            ? "font-extrabold text-red-600"
                            : row.weakCount === 1
                              ? "font-bold text-amber-700"
                              : "text-zinc-400"
                        }
                      >
                        {row.weakCount}
                      </span>
                    </div>

                    <div className="rounded bg-white/80 py-0.5" title="Resistentes">
                      <span className="block text-[9px] text-zinc-400">RES</span>
                      <span
                        className={
                          row.resistCount > 0 ? "font-extrabold text-emerald-700" : "text-zinc-400"
                        }
                      >
                        {row.resistCount}
                      </span>
                    </div>

                    <div className="rounded bg-white/80 py-0.5" title="Imunes">
                      <span className="block text-[9px] text-zinc-400">IMU</span>
                      <span
                        className={
                          row.immuneCount > 0 ? "font-extrabold text-sky-700" : "text-zinc-400"
                        }
                      >
                        {row.immuneCount}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Offensive STAB Coverage */}
        <div className="space-y-2.5 border-t border-zinc-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Swords className="h-4 w-4 text-[var(--pokedex-blue)]" aria-hidden="true" />
              <h3 className="text-xs font-bold tracking-wider text-zinc-700 uppercase">
                Cobertura Ofensiva STAB Super Efetiva
              </h3>
            </div>
            <span className="text-[11px] text-zinc-500">
              Tipos em destaque são atingidos com 2× pelos tipos principais do time
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {POKEMON_TYPES.map((type) => {
              const isCovered = offensiveSet.has(type);
              const style = POKEMON_TYPE_STYLES[type];

              return (
                <span
                  key={type}
                  className={
                    isCovered
                      ? `inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase shadow-2xs ${style.badgeClass}`
                      : "inline-flex items-center rounded-full border border-dashed border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-400 uppercase"
                  }
                >
                  {style.label}
                </span>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
