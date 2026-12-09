"use client";

import { Fragment, useId, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Search, X } from "lucide-react";
import { prefetchEntryDetail, useEntryDetail } from "@/lib/use-pokemon-details";
import {
  EntryDetailErrorState,
  EntryDetailSkeleton,
  MoveCategoryBadge,
  MoveDetailBody,
} from "@/components/pokedex/entry-detail-content";
import { PokemonTypeBadge } from "@/components/pokemon-type-badge";

const LEARN_METHOD_LABELS = {
  "level-up": "Level-up",
  machine: "TM / HM",
  egg: "Egg",
  tutor: "Tutor",
};

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"];

// Carrega sob demanda o corpo do move expandido no accordion exclusivo da página dedicada
function InlineMoveDetailContent({ entry }) {
  const { detail, isLoading, error, retry } = useEntryDetail("move", entry.slug);

  if (error) {
    return <EntryDetailErrorState error={error} onRetry={retry} compact />;
  }

  if (isLoading || !detail) {
    return <EntryDetailSkeleton compact />;
  }

  return <MoveDetailBody detail={detail} entry={entry} compact />;
}

// Tabela pesquisável de golpes (em inglês) com ícones de tipagem, categoria e método de aprendizado;
// no modo "inline" expande no máximo 1 move por vez abaixo da linha selecionada
export function PokemonMovesPanel({
  moves,
  emptyMessage = "Nenhum move registrado para este filtro.",
  onSelectMove = null,
  interactionMode = "modal",
  generationContext = null,
}) {
  const tableId = useId();
  const [search, setSearch] = useState("");
  const [selectedMethod, setSelectedMethod] = useState("all");
  const [expandedMoveKey, setExpandedMoveKey] = useState(null);

  const isInlineMode = interactionMode === "inline";

  // Remove golpes repetidos no mesmo método e ordena colocando primeiro os aprendidos por nível
  const uniqueMoves = useMemo(() => {
    const map = new Map();

    for (const move of moves) {
      const key = `${move.slug}:${move.learnMethod}`;
      const existing = map.get(key);
      if (
        !existing ||
        (move.levelLearnedAt > 0 &&
          (existing.levelLearnedAt === 0 || move.levelLearnedAt < existing.levelLearnedAt))
      ) {
        map.set(key, move);
      }
    }

    return Array.from(map.values()).toSorted((a, b) => {
      if (a.learnMethod === "level-up" && b.learnMethod !== "level-up") {
        return -1;
      }
      if (b.learnMethod === "level-up" && a.learnMethod !== "level-up") {
        return 1;
      }
      if (a.learnMethod === b.learnMethod && a.levelLearnedAt !== b.levelLearnedAt) {
        return a.levelLearnedAt - b.levelLearnedAt;
      }
      return a.name.localeCompare(b.name);
    });
  }, [moves]);

  const availableMethods = useMemo(() => {
    const present = new Set(uniqueMoves.map((m) => m.learnMethod));
    const ordered = [];
    for (const method of LEARN_METHOD_ORDER) {
      if (present.has(method)) {
        ordered.push(method);
        present.delete(method);
      }
    }
    for (const remaining of present) {
      ordered.push(remaining);
    }
    return ordered;
  }, [uniqueMoves]);

  const normalizedQuery = search.trim().toLowerCase();

  const filteredMoves = useMemo(() => {
    return uniqueMoves.filter((move) => {
      if (selectedMethod !== "all" && move.learnMethod !== selectedMethod) {
        return false;
      }
      if (normalizedQuery) {
        return (
          move.name.toLowerCase().includes(normalizedQuery) ||
          move.slug.includes(normalizedQuery) ||
          (move.type && move.type.includes(normalizedQuery)) ||
          (move.damageClass && move.damageClass.includes(normalizedQuery))
        );
      }
      return true;
    });
  }, [uniqueMoves, selectedMethod, normalizedQuery]);

  if (uniqueMoves.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-sm text-zinc-600">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar move, tipo ou categoria (ex: Surf, Fire, Physical)..."
            className="w-full rounded-lg border border-zinc-300 bg-white py-1.5 pr-8 pl-8 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-[var(--pokedex-blue)] focus:outline-none"
          />
          {search.length > 0 ? (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Limpar busca de moves"
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-zinc-400 hover:text-zinc-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setSelectedMethod("all")}
            className={
              selectedMethod === "all"
                ? "rounded-full bg-zinc-900 px-2.5 py-1 text-[11px] font-bold text-white"
                : "rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
            }
          >
            Todos ({uniqueMoves.length})
          </button>

          {availableMethods.map((method) => (
            <button
              key={method}
              type="button"
              onClick={() => setSelectedMethod(method)}
              className={
                selectedMethod === method
                  ? "rounded-full bg-[var(--pokedex-red)] px-2.5 py-1 text-[11px] font-bold text-white"
                  : "rounded-full border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-700 hover:bg-zinc-100"
              }
            >
              {LEARN_METHOD_LABELS[method] ?? method}
            </button>
          ))}
        </div>
      </div>

      {filteredMoves.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-600">
          Nenhum move encontrado para &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div
          className={`${isInlineMode ? "max-h-[34rem]" : "max-h-72"} overflow-x-auto overflow-y-auto rounded-xl border border-zinc-200 bg-white`}
        >
          <table className="w-full min-w-[32rem] border-collapse text-left text-xs">
            <thead className="sticky top-0 z-10 bg-zinc-100 text-[11px] font-bold tracking-wide text-zinc-600 uppercase">
              <tr>
                <th className="px-3 py-2">Move</th>
                <th className="px-3 py-2">Tipo</th>
                <th className="px-3 py-2">Categoria</th>
                <th className="px-3 py-2">Método</th>
                <th className="px-3 py-2 text-right">Nível</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredMoves.map((move) => {
                const moveKey = `${move.slug}-${move.learnMethod}`;
                const isExpanded = isInlineMode && expandedMoveKey === moveKey;
                const detailRowId = `${tableId}-move-${moveKey}`;
                const moveEntry = {
                  kind: "move",
                  slug: move.slug,
                  name: move.name,
                  learnMethod: move.learnMethod,
                  levelLearnedAt: move.levelLearnedAt,
                  generationContext,
                  overrideType: generationContext ? move.type : null,
                  overrideDamageClass: generationContext ? move.damageClass : null,
                };

                const isInteractive = isInlineMode || Boolean(onSelectMove);

                const handleActivateMove = () => {
                  if (isInlineMode) {
                    setExpandedMoveKey((current) => (current === moveKey ? null : moveKey));
                    return;
                  }
                  onSelectMove?.(moveEntry);
                };

                return (
                  <Fragment key={moveKey}>
                    <tr
                      onClick={isInteractive ? handleActivateMove : undefined}
                      onMouseEnter={() => prefetchEntryDetail("move", move.slug)}
                      className={
                        isExpanded
                          ? "group cursor-pointer bg-red-50/70 transition-colors"
                          : isInteractive
                            ? "group cursor-pointer transition-colors hover:bg-red-50/50"
                            : "hover:bg-zinc-50"
                      }
                    >
                      <td className="px-3 py-2 font-semibold text-zinc-900">
                        {isInteractive ? (
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              handleActivateMove();
                            }}
                            onFocus={() => prefetchEntryDetail("move", move.slug)}
                            aria-expanded={isInlineMode ? isExpanded : undefined}
                            aria-controls={isInlineMode ? detailRowId : undefined}
                            aria-label={
                              isInlineMode
                                ? isExpanded
                                  ? `Recolher detalhes do move ${move.name}`
                                  : `Expandir detalhes do move ${move.name}`
                                : `Ver detalhes do move ${move.name}`
                            }
                            className="inline-flex cursor-pointer items-center gap-1.5 text-left font-semibold text-zinc-900 transition-colors group-hover:text-[var(--pokedex-red)] focus-visible:text-[var(--pokedex-red)] focus-visible:underline focus-visible:outline-none"
                          >
                            <span>{move.name}</span>
                            {isInlineMode ? (
                              <ChevronDown
                                className={`h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 ${
                                  isExpanded
                                    ? "rotate-180 text-[var(--pokedex-red)]"
                                    : "group-hover:text-[var(--pokedex-red)]"
                                }`}
                                aria-hidden="true"
                              />
                            ) : (
                              <ChevronRight
                                className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--pokedex-red)]"
                                aria-hidden="true"
                              />
                            )}
                          </button>
                        ) : (
                          move.name
                        )}
                      </td>
                      <td className="px-3 py-2">
                        {move.type ? (
                          <PokemonTypeBadge type={move.type} showIcon />
                        ) : (
                          <span className="text-zinc-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <MoveCategoryBadge damageClass={move.damageClass} />
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded-md bg-zinc-100 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                          {LEARN_METHOD_LABELS[move.learnMethod] ?? move.learnMethod}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-zinc-600">
                        {move.learnMethod === "level-up"
                          ? move.levelLearnedAt > 0
                            ? `Lv. ${move.levelLearnedAt}`
                            : "Inicial"
                          : "—"}
                      </td>
                    </tr>

                    {isExpanded ? (
                      <tr id={detailRowId} className="bg-zinc-50/70">
                        <td colSpan={5} className="border-t border-zinc-200/80 p-0">
                          <InlineMoveDetailContent entry={moveEntry} />
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
