"use client";

import {
  AlertTriangle,
  Crosshair,
  Info,
  RefreshCw,
  Sparkles,
  Swords,
  Users,
  X,
} from "lucide-react";
import { GENERATION_BY_ID } from "@/lib/generations";
import { useEntryDetail } from "@/hooks/use-entry-detail";
import { MoveCategoryBadge } from "@/components/pokedex/detail/pokemon-moves-panel";
import { PokemonTypeBadge } from "@/components/pokedex/pokemon-type-badge";

const TARGET_LABELS = {
  "selected-pokemon": "Um alvo",
  "all-opponents": "Todos os oponentes",
  "all-other-pokemon": "Todos os outros Pokémon",
  "all-pokemon": "Todos em campo",
  user: "Próprio usuário",
  "users-field": "Lado do usuário",
  "opponents-field": "Lado do oponente",
  "entire-field": "Todo o campo",
  "user-and-allies": "Usuário e aliados",
  "all-allies": "Todos os aliados",
  ally: "Um aliado",
  "user-or-ally": "Usuário ou aliado",
  "random-opponent": "Oponente aleatório",
  "specific-move": "Move específico",
  "selected-pokemon-me-first": "Um alvo",
  "fainting-pokemon": "Pokémon aliado nocauteado",
};

const STAT_LABELS = {
  hp: "HP",
  attack: "Attack",
  defense: "Defense",
  "special-attack": "Sp. Atk",
  "special-defense": "Sp. Def",
  speed: "Speed",
  accuracy: "Accuracy",
  evasion: "Evasion",
};

const LEARN_METHOD_LABELS = {
  "level-up": "Level-up",
  machine: "TM / HM",
  egg: "Egg",
  tutor: "Tutor",
};

function formatTargetLabel(target) {
  if (!target) {
    return null;
  }
  return (
    TARGET_LABELS[target] ??
    target
      .split("-")
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ")
  );
}

function formatSlugLabel(slug) {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function EntrySkeleton() {
  return (
    <div className="space-y-4 p-5" aria-busy="true" aria-label="Carregando informações">
      <div className="flex gap-2">
        <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-200" />
        <div className="h-6 w-24 animate-pulse rounded-full bg-zinc-100" />
      </div>
      <div className="grid grid-cols-4 gap-2">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="h-14 animate-pulse rounded-xl bg-zinc-100" />
        ))}
      </div>
      <div className="space-y-2">
        <div className="h-4 w-32 animate-pulse rounded bg-zinc-200" />
        <div className="h-16 animate-pulse rounded-xl bg-zinc-100" />
      </div>
    </div>
  );
}

function MoveDetailBody({ detail, entry }) {
  const effectiveType = entry.overrideType ?? detail.type;
  const effectiveDamageClass = entry.overrideDamageClass ?? detail.damageClass;
  const hasHistoricalDiff =
    entry.generationContext !== null &&
    entry.generationContext !== undefined &&
    (effectiveType !== detail.type || effectiveDamageClass !== detail.damageClass);

  const generationMeta = detail.introducedGeneration
    ? GENERATION_BY_ID.get(detail.introducedGeneration)
    : null;
  const contextGenMeta = entry.generationContext
    ? GENERATION_BY_ID.get(entry.generationContext)
    : null;

  const targetLabel = formatTargetLabel(detail.target);
  const showSeparateFullEffect =
    Boolean(detail.effect) && detail.effect !== detail.shortEffect && detail.shortEffect !== null;

  const secondaryBadges = [];
  if (detail.meta?.ailment) {
    const chance = detail.meta.ailmentChance > 0 ? ` (${detail.meta.ailmentChance}%)` : "";
    secondaryBadges.push(`Status: ${formatSlugLabel(detail.meta.ailment)}${chance}`);
  }
  if (detail.meta?.flinchChance > 0) {
    secondaryBadges.push(`Flinch (${detail.meta.flinchChance}%)`);
  }
  if (detail.meta?.critRate > 0) {
    secondaryBadges.push(`Taxa de crítico +${detail.meta.critRate}`);
  }
  if (detail.meta?.drain > 0) {
    secondaryBadges.push(`Drena ${detail.meta.drain}% do dano`);
  }
  if (detail.meta?.drain < 0) {
    secondaryBadges.push(`Recuo de ${Math.abs(detail.meta.drain)}%`);
  }
  if (detail.meta?.healing > 0) {
    secondaryBadges.push(`Cura ${detail.meta.healing}% do HP`);
  }
  if (detail.meta?.minHits && detail.meta?.maxHits) {
    secondaryBadges.push(
      detail.meta.minHits === detail.meta.maxHits
        ? `Acerta ${detail.meta.minHits}x`
        : `Acerta ${detail.meta.minHits}–${detail.meta.maxHits}x`,
    );
  }

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        {effectiveType ? <PokemonTypeBadge type={effectiveType} size="md" showIcon /> : null}
        <MoveCategoryBadge damageClass={effectiveDamageClass} />
        {generationMeta ? (
          <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700">
            Gen {generationMeta.romanNumeral}
          </span>
        ) : null}
        {entry.learnMethod ? (
          <span className="rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-[11px] font-semibold text-sky-900">
            {LEARN_METHOD_LABELS[entry.learnMethod] ?? entry.learnMethod}
            {entry.learnMethod === "level-up"
              ? entry.levelLearnedAt > 0
                ? ` • Lv. ${entry.levelLearnedAt}`
                : " • Inicial"
              : ""}
          </span>
        ) : null}
      </div>

      {hasHistoricalDiff ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
          Exibindo tipo/categoria conforme a regra da{" "}
          <strong>Gen {contextGenMeta?.romanNumeral ?? entry.generationContext}</strong>{" "}
          (atualmente: {detail.type ? formatSlugLabel(detail.type) : "—"} /{" "}
          {detail.damageClass ? formatSlugLabel(detail.damageClass) : "—"}).
        </div>
      ) : null}

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center">
          <span className="block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            Poder
          </span>
          <span className="font-mono text-base font-extrabold text-zinc-900">
            {detail.power ?? "—"}
          </span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center">
          <span className="block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            Precisão
          </span>
          <span className="font-mono text-base font-extrabold text-zinc-900">
            {detail.accuracy !== null ? `${detail.accuracy}%` : "—"}
          </span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center">
          <span className="block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            PP
          </span>
          <span className="font-mono text-base font-extrabold text-zinc-900">
            {detail.pp ?? "—"}
          </span>
        </div>

        <div className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-center">
          <span className="block text-[10px] font-bold tracking-wider text-zinc-500 uppercase">
            Prioridade
          </span>
          <span
            className={`font-mono text-base font-extrabold ${
              detail.priority > 0
                ? "text-emerald-700"
                : detail.priority < 0
                  ? "text-red-700"
                  : "text-zinc-900"
            }`}
          >
            {detail.priority > 0 ? `+${detail.priority}` : detail.priority}
          </span>
        </div>
      </div>

      {targetLabel || detail.effectChance !== null ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-700">
          {targetLabel ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 font-semibold">
              <Crosshair className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
              <span>Alvo: {targetLabel}</span>
            </span>
          ) : null}
          {detail.effectChance !== null ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 font-semibold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              <span>Chance de efeito: {detail.effectChance}%</span>
            </span>
          ) : null}
        </div>
      ) : null}

      {secondaryBadges.length > 0 || detail.statChanges.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {detail.statChanges.map((item) => (
            <span
              key={`${item.stat}-${item.change}`}
              className={
                item.change > 0
                  ? "rounded-full border border-emerald-300 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-900"
                  : "rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-900"
              }
            >
              {STAT_LABELS[item.stat] ?? formatSlugLabel(item.stat)}{" "}
              {item.change > 0 ? `+${item.change}` : item.change}
            </span>
          ))}
          {secondaryBadges.map((badge) => (
            <span
              key={badge}
              className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-800"
            >
              {badge}
            </span>
          ))}
        </div>
      ) : null}

      {detail.shortEffect || detail.effect ? (
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
            Efeito em Batalha
          </h4>
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed font-medium text-zinc-900">
            {detail.shortEffect ?? detail.effect}
          </p>
          {showSeparateFullEffect ? (
            <p className="text-xs leading-relaxed text-zinc-600">{detail.effect}</p>
          ) : null}
        </div>
      ) : null}

      {detail.flavorText ? (
        <div className="space-y-1.5">
          <h4 className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
            Descrição do Jogo
          </h4>
          <p className="rounded-xl border border-zinc-200 bg-white p-3 text-xs leading-relaxed text-zinc-700 italic">
            &ldquo;{detail.flavorText}&rdquo;
          </p>
        </div>
      ) : null}

      {!detail.shortEffect && !detail.effect && !detail.flavorText ? (
        <p className="text-xs text-zinc-500">
          Nenhuma descrição detalhada cadastrada na PokéAPI para este move.
        </p>
      ) : null}
    </div>
  );
}

function AbilityDetailBody({ detail, entry }) {
  const generationMeta = detail.introducedGeneration
    ? GENERATION_BY_ID.get(detail.introducedGeneration)
    : null;
  const showSeparateFullEffect =
    Boolean(detail.effect) && detail.effect !== detail.shortEffect && detail.shortEffect !== null;

  return (
    <div className="space-y-4 p-5">
      <div className="flex flex-wrap items-center gap-2">
        {entry.isHidden ? (
          <span className="rounded-full border border-purple-300 bg-purple-100 px-2.5 py-0.5 text-[11px] font-extrabold text-purple-900 uppercase">
            Hidden Ability
          </span>
        ) : (
          <span className="rounded-full border border-zinc-300 bg-zinc-100 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700 uppercase">
            Habilidade Padrão
          </span>
        )}
        {generationMeta ? (
          <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-bold text-zinc-700">
            Introduzida na Gen {generationMeta.romanNumeral}
          </span>
        ) : null}
        {detail.pokemonCount > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[11px] font-semibold text-zinc-600">
            <Users className="h-3 w-3 text-zinc-400" aria-hidden="true" />
            <span>{detail.pokemonCount} Pokémon</span>
          </span>
        ) : null}
      </div>

      {detail.shortEffect || detail.effect ? (
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
            Efeito da Habilidade
          </h4>
          <p className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs leading-relaxed font-medium text-zinc-900">
            {detail.shortEffect ?? detail.effect}
          </p>
          {showSeparateFullEffect ? (
            <p className="text-xs leading-relaxed text-zinc-600">{detail.effect}</p>
          ) : null}
        </div>
      ) : null}

      {detail.flavorText ? (
        <div className="space-y-1.5">
          <h4 className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
            Descrição do Jogo
          </h4>
          <p className="rounded-xl border border-zinc-200 bg-white p-3 text-xs leading-relaxed text-zinc-700 italic">
            &ldquo;{detail.flavorText}&rdquo;
          </p>
        </div>
      ) : null}

      {detail.effectChanges.length > 0 ? (
        <div className="space-y-2">
          <h4 className="text-[11px] font-bold tracking-wider text-zinc-500 uppercase">
            Mudanças em Gerações Anteriores
          </h4>
          <div className="space-y-1.5">
            {detail.effectChanges.map((change, index) => (
              <div
                key={`${change.versionGroup}-${index}`}
                className="rounded-xl border border-amber-200 bg-amber-50/70 p-2.5 text-xs text-amber-950"
              >
                <span className="font-bold">
                  {change.versionGroup}
                  {change.generation
                    ? ` (Gen ${GENERATION_BY_ID.get(change.generation)?.romanNumeral ?? change.generation})`
                    : ""}
                  :{" "}
                </span>
                <span>{change.effect}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {!detail.shortEffect && !detail.effect && !detail.flavorText ? (
        <p className="text-xs text-zinc-500">
          Nenhuma descrição detalhada cadastrada na PokéAPI para esta habilidade.
        </p>
      ) : null}
    </div>
  );
}

// Painel sobreposto dentro do modal de detalhes do Pokémon para inspecionar um move ou habilidade
export function EntryDetailOverlay({ entry, onClose }) {
  const { detail, isLoading, error, retry } = useEntryDetail(entry.kind, entry.slug);

  const isAbility = entry.kind === "ability";
  const HeaderIcon = isAbility ? Sparkles : Swords;
  const headerTitle = detail?.name ?? entry.name;

  return (
    <div
      className="absolute inset-0 z-30 flex items-center justify-center bg-zinc-950/60 p-3 backdrop-blur-[2px] sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="entry-detail-overlay-title"
      onClick={(event) => {
        event.stopPropagation();
        onClose();
      }}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border-2 border-zinc-900 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-zinc-800 bg-zinc-900 px-4 py-3 text-white">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-yellow-300/15 text-yellow-300">
              <HeaderIcon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <span className="block text-[10px] font-bold tracking-wider text-zinc-400 uppercase">
                {isAbility ? "Detalhes da Habilidade" : "Detalhes do Move"}
              </span>
              <h3
                id="entry-detail-overlay-title"
                className="truncate text-base font-extrabold tracking-tight text-white"
              >
                {headerTitle}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isAbility ? "Fechar detalhes da habilidade" : "Fechar detalhes do move"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 transition-colors hover:bg-zinc-700 hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {error ? (
            <div className="flex flex-col items-center justify-center gap-3 p-8 text-center">
              <AlertTriangle className="h-7 w-7 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-sm font-bold text-zinc-900">
                  Não foi possível carregar as informações
                </p>
                <p className="mt-1 text-xs text-zinc-600">{error}</p>
              </div>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--pokedex-red)] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[var(--pokedex-red-dark)]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : isLoading || !detail ? (
            <EntrySkeleton />
          ) : isAbility ? (
            <AbilityDetailBody detail={detail} entry={entry} />
          ) : (
            <MoveDetailBody detail={detail} entry={entry} />
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-zinc-200 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3 w-3" aria-hidden="true" />
            <span>Pressione Esc ou clique fora para voltar</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="font-bold text-zinc-700 hover:text-[var(--pokedex-red)]"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
