"use client";

import { memo, useState } from "react";
import Image from "next/image";
import { GENERATION_BY_ID } from "@/lib/generations";
import { POKEMON_TYPE_STYLES, REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { PokemonStatBars } from "@/components/pokedex/pokemon-stat-bars";
import { PokemonTypeBadge } from "@/components/pokedex/pokemon-type-badge";
import type { PokemonSummary } from "@/types/pokemon";

interface PokemonCardProps {
  pokemon: PokemonSummary;
  onSelect?: (pokemon: PokemonSummary) => void;
  onPrefetch?: (slug: string) => void;
}

export const PokemonCard = memo(function PokemonCard({
  pokemon,
  onSelect,
  onPrefetch,
}: PokemonCardProps) {
  const [failedPrimarySlug, setFailedPrimarySlug] = useState<string | null>(null);

  const primaryType = pokemon.types[0] ?? "normal";
  const accentHex = POKEMON_TYPE_STYLES[primaryType].accentHex;
  const generationMeta = GENERATION_BY_ID.get(pokemon.introducedGeneration);
  const regionalBadge = pokemon.regionalForm ? REGIONAL_BADGE_STYLES[pokemon.regionalForm] : null;

  const imageSrc =
    failedPrimarySlug === pokemon.slug && pokemon.fallbackSpriteUrl
      ? pokemon.fallbackSpriteUrl
      : pokemon.spriteUrl;

  return (
    <article className="pokemon-card-item group relative flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-200 bg-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--pokedex-red)] hover:shadow-md">
      {/* Subtle type-colored top bar */}
      <div className="h-1.5 w-full" style={{ backgroundColor: accentHex }} aria-hidden="true" />

      <button
        type="button"
        onClick={() => onSelect?.(pokemon)}
        onMouseEnter={() => onPrefetch?.(pokemon.slug)}
        onFocus={() => onPrefetch?.(pokemon.slug)}
        className="flex flex-1 flex-col p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--pokedex-blue)] focus-visible:ring-inset"
        aria-label={`Ver detalhes de ${pokemon.displayName} (${formatDexNumber(pokemon.nationalDexNumber)})`}
      >
        {/* Top Metadata Row */}
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-xs font-bold text-zinc-500">
            {formatDexNumber(pokemon.nationalDexNumber)}
          </span>

          <div className="flex items-center gap-1.5">
            {regionalBadge ? (
              <span
                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold tracking-wide uppercase ${regionalBadge.badgeClass}`}
              >
                {regionalBadge.label}
              </span>
            ) : null}

            <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-bold text-zinc-600">
              Gen {generationMeta?.romanNumeral ?? pokemon.introducedGeneration}
            </span>
          </div>
        </div>

        {/* Artwork Stage */}
        <div className="relative my-3 flex h-36 items-center justify-center rounded-xl border border-zinc-100 bg-gradient-to-b from-zinc-50 to-zinc-100/80 p-3">
          <Image
            src={imageSrc}
            alt={pokemon.displayName}
            width={128}
            height={128}
            sizes="(max-width: 640px) 45vw, (max-width: 1024px) 28vw, 180px"
            className="h-28 w-28 object-contain drop-shadow-sm transition-transform duration-200 group-hover:scale-105"
            onError={() => {
              if (failedPrimarySlug !== pokemon.slug && pokemon.fallbackSpriteUrl) {
                setFailedPrimarySlug(pokemon.slug);
              }
            }}
          />
        </div>

        {/* Name & Types */}
        <div className="mb-3 space-y-2">
          <h2 className="truncate text-base font-extrabold tracking-tight text-zinc-900 group-hover:text-[var(--pokedex-red)]">
            {pokemon.displayName}
          </h2>

          <div className="flex flex-wrap items-center gap-1.5">
            {pokemon.types.map((type) => (
              <PokemonTypeBadge key={type} type={type} />
            ))}
          </div>
        </div>

        {/* Base Stats */}
        <div className="mt-auto border-t border-zinc-100 pt-3">
          <PokemonStatBars stats={pokemon.stats} bst={pokemon.bst} />
        </div>
      </button>
    </article>
  );
});
