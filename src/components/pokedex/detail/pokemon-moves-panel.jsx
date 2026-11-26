"use client";

import { useMemo, useState } from "react";
import { ChevronRight, CircleDot, Search, Swords, Wand2, X } from "lucide-react";
import { prefetchEntryDetail } from "@/hooks/use-entry-detail";
import { PokemonTypeBadge } from "@/components/pokedex/pokemon-type-badge";

const LEARN_METHOD_LABELS = {
  "level-up": "Level-up",
  machine: "TM / HM",
  egg: "Egg",
  tutor: "Tutor",
};

const LEARN_METHOD_ORDER = ["level-up", "machine", "tutor", "egg"];

// Visual e ícone para indicar rapidamente se o golpe é físico, especial ou de status
const DAMAGE_CLASS_STYLES = {
  physical: {
    label: "Physical",
    title: "Golpe Físico (usa Attack)",
    badgeClass: "border-orange-300 bg-orange-100 text-orange-900",
    icon: Swords,
  },
  special: {
    label: "Special",
    title: "Golpe Especial (usa Sp. Atk)",
    badgeClass: "border-indigo-300 bg-indigo-100 text-indigo-900",
    icon: Wand2,
  },
  status: {
    label: "Status",
    title: "Golpe de Status (efeito sem dano direto)",
    badgeClass: "border-zinc-300 bg-zinc-100 text-zinc-700",
    icon: CircleDot,
  },
};

export function MoveCategoryBadge({ damageClass }) {
  const style = damageClass ? DAMAGE_CLASS_STYLES[damageClass] : null;
  if (!style) {
    return <span className="text-zinc-400">—</span>;
  }

  const Icon = style.icon;
  return (
    <span
      title={style.title}
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${style.badgeClass}`}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>{style.label}</span>
    </span>
  );
}

// Tabela pesquisável de golpes (em inglês) com ícones de tipagem, categoria e método de aprendizado
export function PokemonMovesPanel({
  moves,
  emptyMessage = "Nenhum move registrado para este filtro.",
  onSelectMove,
  generationContext = null,
}) {
  const [search, setSearch] = useState("");
  const [selectedMethod, setSelectedMethod] = useState("all");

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
        <div className="max-h-72 overflow-x-auto overflow-y-auto rounded-xl border border-zinc-200 bg-white">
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
                const handleOpenMove = () => {
                  onSelectMove?.({
                    kind: "move",
                    slug: move.slug,
                    name: move.name,
                    learnMethod: move.learnMethod,
                    levelLearnedAt: move.levelLearnedAt,
                    generationContext,
                    overrideType: generationContext ? move.type : null,
                    overrideDamageClass: generationContext ? move.damageClass : null,
                  });
                };

                return (
                  <tr
                    key={`${move.slug}-${move.learnMethod}`}
                    onClick={onSelectMove ? handleOpenMove : undefined}
                    onMouseEnter={() => prefetchEntryDetail("move", move.slug)}
                    className={
                      onSelectMove
                        ? "group cursor-pointer transition-colors hover:bg-red-50/50"
                        : "hover:bg-zinc-50"
                    }
                  >
                    <td className="px-3 py-2 font-semibold text-zinc-900">
                      {onSelectMove ? (
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            handleOpenMove();
                          }}
                          onFocus={() => prefetchEntryDetail("move", move.slug)}
                          aria-label={`Ver detalhes do move ${move.name}`}
                          className="inline-flex items-center gap-1 text-left font-semibold text-zinc-900 transition-colors group-hover:text-[var(--pokedex-red)] focus-visible:text-[var(--pokedex-red)] focus-visible:underline focus-visible:outline-none"
                        >
                          <span>{move.name}</span>
                          <ChevronRight
                            className="h-3.5 w-3.5 text-zinc-400 transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--pokedex-red)]"
                            aria-hidden="true"
                          />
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
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
