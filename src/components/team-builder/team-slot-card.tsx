"use client";

import { memo, useState } from "react";
import Image from "next/image";
import { Eye, Lock, ShieldCheck, Swords, Unlock, Wand2 } from "lucide-react";
import { REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { getAttackerProfile } from "@/lib/type-chart";
import { PokemonTypeBadge } from "@/components/pokedex/pokemon-type-badge";
import type { PokemonSummary } from "@/types/pokemon";
import type { AttackerProfile, CoreSlotRole, TeamSlotState } from "@/types/team-builder";

interface TeamSlotCardProps {
  slot: TeamSlotState;
  onSelectRecommendation: (slotIndex: number, recIndex: number) => void;
  onToggleLock: (slotIndex: number) => void;
  onInspectPokemon: (pokemon: PokemonSummary) => void;
  onPrefetchPokemon?: (slug: string) => void;
}

const ROLE_CONFIG: Record<CoreSlotRole, { label: string; headerClass: string }> = {
  water: { label: "Núcleo Water", headerClass: "bg-sky-600 text-white" },
  fire: { label: "Núcleo Fire", headerClass: "bg-orange-600 text-white" },
  grass: { label: "Núcleo Grass", headerClass: "bg-emerald-600 text-white" },
  coverage: { label: "Cobertura", headerClass: "bg-zinc-900 text-white" },
  random: { label: "Aleatório", headerClass: "bg-purple-700 text-white" },
};

const ATTACKER_BADGE: Record<
  AttackerProfile,
  { label: string; badgeClass: string; icon: typeof Swords }
> = {
  physical: {
    label: "Físico",
    badgeClass: "bg-orange-100 text-orange-900 border-orange-300",
    icon: Swords,
  },
  special: {
    label: "Especial",
    badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-300",
    icon: Wand2,
  },
  mixed: {
    label: "Misto",
    badgeClass: "bg-teal-100 text-teal-900 border-teal-300",
    icon: ShieldCheck,
  },
};

export const TeamSlotCard = memo(function TeamSlotCard({
  slot,
  onSelectRecommendation,
  onToggleLock,
  onInspectPokemon,
  onPrefetchPokemon,
}: TeamSlotCardProps) {
  const [failedSlugs, setFailedSlugs] = useState<ReadonlySet<string>>(() => new Set());

  const activePokemon = slot.recommendations[slot.selectedIndex] ?? null;
  const roleMeta = ROLE_CONFIG[slot.role];
  const roleTitle =
    slot.role === "coverage"
      ? `Slot ${slot.slotIndex + 1} • Cobertura`
      : `Slot ${slot.slotIndex + 1} • ${roleMeta.label}`;

  const markSlugFailed = (slug: string) => {
    setFailedSlugs((prev) => {
      if (prev.has(slug)) {
        return prev;
      }
      const next = new Set(prev);
      next.add(slug);
      return next;
    });
  };

  if (!activePokemon) {
    return (
      <article className="flex flex-col overflow-hidden rounded-2xl border-2 border-dashed border-zinc-300 bg-white">
        <div className={`px-3.5 py-2 text-xs font-extrabold uppercase ${roleMeta.headerClass}`}>
          {roleTitle}
        </div>
        <div className="flex flex-1 items-center justify-center p-8 text-center text-xs text-zinc-500">
          Nenhum Pokémon elegível disponível com os filtros atuais.
        </div>
      </article>
    );
  }

  const attackerProfile = getAttackerProfile(activePokemon);
  const attackerMeta = ATTACKER_BADGE[attackerProfile];
  const AttackerIcon = attackerMeta.icon;
  const regionalBadge = activePokemon.regionalForm
    ? REGIONAL_BADGE_STYLES[activePokemon.regionalForm]
    : null;

  const activeImageSrc =
    failedSlugs.has(activePokemon.slug) && activePokemon.fallbackSpriteUrl
      ? activePokemon.fallbackSpriteUrl
      : activePokemon.spriteUrl;

  return (
    <article
      className={
        slot.locked
          ? "flex flex-col overflow-hidden rounded-2xl border-2 border-amber-400 bg-white shadow-md ring-2 ring-amber-300/60 transition-all"
          : "flex flex-col overflow-hidden rounded-2xl border-2 border-zinc-200 bg-white shadow-sm transition-all hover:border-zinc-300"
      }
    >
      {/* Slot Header with Role + Lock Toggle */}
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2 ${roleMeta.headerClass}`}
      >
        <span className="truncate text-xs font-extrabold tracking-wide uppercase">{roleTitle}</span>

        <button
          type="button"
          onClick={() => onToggleLock(slot.slotIndex)}
          aria-pressed={slot.locked}
          aria-label={
            slot.locked
              ? `Destravar slot ${slot.slotIndex + 1}`
              : `Travar slot ${slot.slotIndex + 1}`
          }
          className={
            slot.locked
              ? "inline-flex items-center gap-1 rounded-lg bg-amber-300 px-2.5 py-1 text-[11px] font-extrabold text-zinc-950 shadow-xs transition-colors hover:bg-amber-200"
              : "inline-flex items-center gap-1 rounded-lg bg-black/25 px-2.5 py-1 text-[11px] font-bold text-white transition-colors hover:bg-black/45"
          }
        >
          {slot.locked ? (
            <>
              <Lock className="h-3 w-3" aria-hidden="true" />
              <span>Travado</span>
            </>
          ) : (
            <>
              <Unlock className="h-3 w-3" aria-hidden="true" />
              <span>Travar</span>
            </>
          )}
        </button>
      </div>

      {/* Active Pokémon Showcase */}
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono text-[11px] font-bold text-zinc-500">
                {formatDexNumber(activePokemon.nationalDexNumber)}
              </span>
              {regionalBadge ? (
                <span
                  className={`rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase ${regionalBadge.badgeClass}`}
                >
                  {regionalBadge.label}
                </span>
              ) : null}
            </div>
            <h3 className="truncate text-base font-extrabold tracking-tight text-zinc-900">
              {activePokemon.displayName}
            </h3>
          </div>

          <button
            type="button"
            onClick={() => onInspectPokemon(activePokemon)}
            onMouseEnter={() => onPrefetchPokemon?.(activePokemon.slug)}
            onFocus={() => onPrefetchPokemon?.(activePokemon.slug)}
            aria-label={`Ver detalhes completos de ${activePokemon.displayName}`}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-bold text-zinc-700 transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50 hover:text-[var(--pokedex-red)]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Detalhes</span>
          </button>
        </div>

        {/* Artwork + Core Combat Summary */}
        <div className="my-3 flex items-center gap-3 rounded-xl border border-zinc-100 bg-zinc-50 p-3">
          <div className="relative flex h-20 w-20 shrink-0 items-center justify-center">
            <Image
              src={activeImageSrc}
              alt={activePokemon.displayName}
              width={80}
              height={80}
              className="h-20 w-20 object-contain drop-shadow-xs"
              onError={() => markSlugFailed(activePokemon.slug)}
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap gap-1">
              {activePokemon.types.map((type) => (
                <PokemonTypeBadge key={type} type={type} />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-yellow-300">
                BST {activePokemon.bst}
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold ${attackerMeta.badgeClass}`}
              >
                <AttackerIcon className="h-2.5 w-2.5" aria-hidden="true" />
                {attackerMeta.label}
              </span>
            </div>

            <div className="flex items-center gap-3 font-mono text-[11px] text-zinc-600">
              <span>
                ATK <strong className="text-zinc-900">{activePokemon.stats.attack}</strong>
              </span>
              <span>
                SPA <strong className="text-zinc-900">{activePokemon.stats.specialAttack}</strong>
              </span>
              <span>
                SPE <strong className="text-zinc-900">{activePokemon.stats.speed}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* 3 Clickable Recommendations */}
        <div className="mt-auto space-y-1.5 border-t border-zinc-100 pt-3">
          <span className="block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            Recomendações ({slot.recommendations.length}) — clique para alternar
          </span>

          <div className="grid grid-cols-3 gap-1.5">
            {slot.recommendations.map((rec, recIndex) => {
              const isSelected = recIndex === slot.selectedIndex;
              const recImageSrc =
                failedSlugs.has(rec.slug) && rec.fallbackSpriteUrl
                  ? rec.fallbackSpriteUrl
                  : rec.spriteUrl;

              return (
                <button
                  key={rec.slug}
                  type="button"
                  onClick={() => onSelectRecommendation(slot.slotIndex, recIndex)}
                  onMouseEnter={() => onPrefetchPokemon?.(rec.slug)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "flex flex-col items-center rounded-xl border-2 border-[var(--pokedex-red)] bg-red-50/80 p-1.5 text-center shadow-2xs transition-all"
                      : "flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-1.5 text-center transition-colors hover:border-[var(--pokedex-blue)] hover:bg-sky-50/50"
                  }
                >
                  <Image
                    src={recImageSrc}
                    alt={rec.displayName}
                    width={40}
                    height={40}
                    className="h-10 w-10 object-contain"
                    onError={() => markSlugFailed(rec.slug)}
                  />
                  <span className="mt-0.5 w-full truncate text-[10px] font-bold text-zinc-900">
                    {rec.displayName}
                  </span>
                  <span className="font-mono text-[9px] font-semibold text-zinc-500">
                    BST {rec.bst}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </article>
  );
});
