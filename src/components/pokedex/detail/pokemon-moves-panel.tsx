"use client";

import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { PokemonMoveEntry } from "@/types/pokemon";

interface PokemonMovesPanelProps {
  moves: PokemonMoveEntry[];
  emptyMessage?: string;
}

const LEARN_METHOD_LABELS: Record<string, string> = {
  "level-up": "Level-up",
  machine: "TM / HM",
  egg: "Egg",
  tutor: "Tutor",
};

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"] as const;

export function PokemonMovesPanel({
  moves,
  emptyMessage = "Nenhum move registrado para este filtro.",
}: PokemonMovesPanelProps) {
  const [search, setSearch] = useState("");
  const [selectedMethod, setSelectedMethod] = useState<string>("all");

  // Deduplicate moves per (slug + learnMethod), keeping the lowest positive level
  const uniqueMoves = useMemo(() => {
    const map = new Map<string, PokemonMoveEntry>();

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
    const ordered: string[] = [];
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
          move.name.toLowerCase().includes(normalizedQuery) || move.slug.includes(normalizedQuery)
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
      {/* Search & Method Filter Bar */}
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
            placeholder="Buscar move em inglês (ex: Thunderbolt, Surf)..."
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

      {/* Moves List */}
      {filteredMoves.length === 0 ? (
        <div className="rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center text-xs text-zinc-600">
          Nenhum move encontrado para &ldquo;{search}&rdquo;.
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto rounded-xl border border-zinc-200 bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead className="sticky top-0 bg-zinc-100 text-[11px] font-bold tracking-wide text-zinc-600 uppercase">
              <tr>
                <th className="px-3 py-2">Move</th>
                <th className="px-3 py-2">Método</th>
                <th className="px-3 py-2 text-right">Nível</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {filteredMoves.map((move) => (
                <tr key={`${move.slug}-${move.learnMethod}`} className="hover:bg-zinc-50">
                  <td className="px-3 py-2 font-semibold text-zinc-900">{move.name}</td>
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
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
