"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { prefetchEntryDetail, useEntryDetail } from "@/lib/use-pokemon-details";
import {
  AbilityDetailBody,
  EntryDetailErrorState,
  EntryDetailSkeleton,
} from "@/components/pokedex/entry-detail-content";

// Carrega os detalhes da habilidade sob demanda apenas quando o accordion é aberto
function AbilityAccordionPanel({ ability }) {
  const { detail, isLoading, error, retry } = useEntryDetail("ability", ability.slug);

  if (error) {
    return <EntryDetailErrorState error={error} onRetry={retry} compact />;
  }

  if (isLoading || !detail) {
    return <EntryDetailSkeleton compact />;
  }

  return (
    <AbilityDetailBody
      detail={detail}
      entry={{
        kind: "ability",
        slug: ability.slug,
        name: ability.name,
        isHidden: ability.isHidden,
      }}
      compact
    />
  );
}

// Lista de abilities em formato accordion acessível para a página dedicada do Pokémon
export function AbilityAccordionList({ abilities, compact = false }) {
  const baseId = useId();
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());

  const toggleAbility = (key) => {
    setExpandedKeys((previous) => {
      const next = new Set(previous);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  return (
    <div className="space-y-2">
      {abilities.map((ability) => {
        const key = `${ability.slot}-${ability.slug}`;
        const isExpanded = expandedKeys.has(key);
        const buttonId = `${baseId}-btn-${key}`;
        const panelId = `${baseId}-panel-${key}`;

        return (
          <div
            key={key}
            className={
              ability.isHidden
                ? "overflow-hidden rounded-xl border border-purple-300 bg-purple-50/50 transition-colors"
                : "overflow-hidden rounded-xl border border-zinc-200 bg-white transition-colors"
            }
          >
            <button
              id={buttonId}
              type="button"
              aria-expanded={isExpanded}
              aria-controls={panelId}
              onClick={() => toggleAbility(key)}
              onMouseEnter={() => prefetchEntryDetail("ability", ability.slug)}
              onFocus={() => prefetchEntryDetail("ability", ability.slug)}
              className={
                ability.isHidden
                  ? `flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-purple-100/70 focus-visible:ring-2 focus-visible:ring-[var(--pokedex-blue)] focus-visible:outline-none focus-visible:ring-inset ${compact ? "px-3 py-2" : "px-3.5 py-2.5"}`
                  : `flex w-full cursor-pointer items-center justify-between gap-3 text-left transition-colors hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-[var(--pokedex-blue)] focus-visible:outline-none focus-visible:ring-inset ${compact ? "px-3 py-2" : "px-3.5 py-2.5"}`
              }
            >
              <span className="flex min-w-0 flex-wrap items-center gap-2">
                <span
                  className={
                    ability.isHidden
                      ? "text-xs font-extrabold text-purple-950 sm:text-sm"
                      : "text-xs font-extrabold text-zinc-900 sm:text-sm"
                  }
                >
                  {ability.name}
                </span>
                {ability.isHidden ? (
                  <span className="rounded-md bg-purple-200 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-900 uppercase">
                    Hidden Ability
                  </span>
                ) : null}
              </span>

              <ChevronDown
                className={`h-4 w-4 shrink-0 text-zinc-500 transition-transform duration-200 ${
                  isExpanded ? "rotate-180 text-[var(--pokedex-red)]" : ""
                }`}
                aria-hidden="true"
              />
            </button>

            {isExpanded ? (
              <div
                id={panelId}
                role="region"
                aria-labelledby={buttonId}
                className="border-t border-zinc-200/80 bg-white"
              >
                <AbilityAccordionPanel ability={ability} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
