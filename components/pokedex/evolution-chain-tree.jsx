"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { formatDexNumber } from "@/lib/pokemon-styles";
import { PokemonSprite } from "@/components/pokemon-sprite";

// Desenha um estágio da família evolutiva como Link (modo página) ou botão (modo modal)
function EvolutionStageCard({ node, currentSpeciesSlug, mode, buildSpeciesHref, onSelectSpecies }) {
  const isCurrent = node.speciesSlug === currentSpeciesSlug;
  const stageClass = isCurrent
    ? "flex w-32 flex-col items-center rounded-xl border-2 border-[var(--pokedex-red)] bg-red-50/70 p-2.5 text-center shadow-xs transition-transform hover:scale-[1.02]"
    : "flex w-32 flex-col items-center rounded-xl border border-zinc-200 bg-white p-2.5 text-center transition-all hover:border-[var(--pokedex-blue)] hover:bg-sky-50/40";

  const stageBody = (
    <>
      <div className="relative flex h-16 w-16 items-center justify-center">
        <PokemonSprite
          src={node.spriteUrl}
          fallbackSrc={node.fallbackSpriteUrl ?? null}
          alt={node.displayName}
          width={64}
          height={64}
          className="h-14 w-14 object-contain"
        />
      </div>
      <span className="font-mono text-[10px] font-bold text-zinc-500">
        {formatDexNumber(node.speciesId)}
      </span>
      <span className="w-full truncate text-xs font-bold text-zinc-900">{node.displayName}</span>
    </>
  );

  return (
    <div className="flex flex-col items-center gap-3 sm:flex-row sm:items-center">
      {node.conditionLabel ? (
        <div className="flex flex-col items-center gap-1 px-1 text-center">
          <ArrowRight className="h-4 w-4 rotate-90 text-zinc-400 sm:rotate-0" aria-hidden="true" />
          <span className="max-w-28 rounded-md bg-zinc-100 px-2 py-0.5 text-[10px] leading-tight font-semibold text-zinc-600">
            {node.conditionLabel}
          </span>
        </div>
      ) : null}

      {mode === "page" && buildSpeciesHref ? (
        <Link
          href={buildSpeciesHref(node.speciesSlug)}
          aria-current={isCurrent ? "page" : undefined}
          className={stageClass}
        >
          {stageBody}
        </Link>
      ) : (
        <button
          type="button"
          onClick={() => onSelectSpecies?.(node.speciesSlug)}
          aria-current={isCurrent ? "true" : undefined}
          className={stageClass}
        >
          {stageBody}
        </button>
      )}

      {node.evolvesTo.length > 0 ? (
        <div className="flex flex-col gap-3">
          {node.evolvesTo.map((child) => (
            <EvolutionStageCard
              key={child.speciesSlug}
              node={child}
              currentSpeciesSlug={currentSpeciesSlug}
              mode={mode}
              buildSpeciesHref={buildSpeciesHref}
              onSelectSpecies={onSelectSpecies}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

// Painel interativo com a linha evolutiva completa; navega por URL na página dedicada ou troca no modal
export function EvolutionChainTree({
  chain,
  currentSpeciesSlug,
  mode = "modal",
  buildSpeciesHref = null,
  onSelectSpecies = null,
}) {
  const hasEvolutions = chain.evolvesTo.length > 0;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
          Linha Evolutiva
        </h3>
        {!hasEvolutions ? (
          <span className="text-xs font-medium text-zinc-500">Sem evoluções</span>
        ) : (
          <span className="text-xs text-zinc-500">
            {mode === "page"
              ? "Clique em um estágio para abrir a página do Pokémon"
              : "Clique em um estágio para inspecionar"}
          </span>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-zinc-200 bg-zinc-50/70 p-4">
        <div className="inline-flex min-w-full justify-center">
          <EvolutionStageCard
            node={chain}
            currentSpeciesSlug={currentSpeciesSlug}
            mode={mode}
            buildSpeciesHref={buildSpeciesHref}
            onSelectSpecies={onSelectSpecies}
          />
        </div>
      </div>
    </div>
  );
}
