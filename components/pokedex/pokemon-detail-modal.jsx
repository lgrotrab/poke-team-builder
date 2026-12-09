"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Flame,
  GitBranch,
  Info,
  Layers,
  MapPin,
  RefreshCw,
  Ruler,
  Scale,
  Sparkles,
  Swords,
  X,
} from "lucide-react";
import { GENERATION_BY_ID } from "@/lib/generations";
import { POKEMON_TYPE_STYLES, REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { prefetchEntryDetail, usePokemonDetail } from "@/lib/use-pokemon-details";
import { AddToTeamControl } from "@/components/pokedex/add-to-team-control";
import { EntryDetailOverlay } from "@/components/pokedex/entry-detail-overlay";
import { EvolutionChainTree } from "@/components/pokedex/evolution-chain-tree";
import { PokemonEncountersPanel } from "@/components/pokedex/pokemon-encounters-panel";
import { PokemonGenerationDiffs } from "@/components/pokedex/pokemon-generation-diffs";
import { PokemonMovesPanel } from "@/components/pokedex/pokemon-moves-panel";
import { PokemonStatBars } from "@/components/pokemon-stat-bars";
import { PokemonTypeBadge } from "@/components/pokemon-type-badge";

const TABS = [
  { id: "overview", label: "Visão Geral", icon: GitBranch },
  { id: "moves", label: "Moves", icon: Swords },
  { id: "encounters", label: "Captura", icon: MapPin },
  { id: "generations", label: "Por Geração", icon: Layers },
];

function DetailModalSkeleton() {
  return (
    <div className="space-y-6 p-5 sm:p-6" aria-busy="true" aria-label="Carregando detalhes">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-[14rem_1fr]">
        <div className="h-52 animate-pulse rounded-2xl bg-zinc-200" />
        <div className="space-y-3">
          <div className="h-6 w-48 animate-pulse rounded bg-zinc-200" />
          <div className="flex gap-2">
            <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-200" />
            <div className="h-6 w-20 animate-pulse rounded-full bg-zinc-100" />
          </div>
          <div className="space-y-2 pt-2">
            {Array.from({ length: 6 }, (_, idx) => (
              <div key={idx} className="h-2.5 w-full animate-pulse rounded-full bg-zinc-200" />
            ))}
          </div>
        </div>
      </div>
      <div className="h-44 animate-pulse rounded-2xl bg-zinc-100" />
    </div>
  );
}

// Conteúdo interno do modal; reinicia abas e filtros automaticamente ao trocar de Pokémon ou forma
function PokemonDetailContent({
  detail,
  isUpdating,
  initialGeneration,
  teamSlots,
  onAssignToTeamSlot,
  onNavigateToTeamBuilder,
  onSelectSlug,
  onSelectEntry,
}) {
  const [activeTab, setActiveTab] = useState("overview");
  const [failedPrimarySlug, setFailedPrimarySlug] = useState(null);

  const primaryType = detail.types[0] ?? "normal";
  const accentHex = POKEMON_TYPE_STYLES[primaryType].accentHex;
  const regionalBadge = detail.regionalForm ? REGIONAL_BADGE_STYLES[detail.regionalForm] : null;
  const generationMeta = GENERATION_BY_ID.get(detail.introducedGeneration);

  const imageSrc =
    failedPrimarySlug === detail.slug && detail.fallbackSpriteUrl
      ? detail.fallbackSpriteUrl
      : detail.spriteUrl;

  const heightMeters = (detail.heightDecimeters / 10).toFixed(1).replace(".", ",");
  const weightKg = (detail.weightHectograms / 10).toFixed(1).replace(".", ",");

  return (
    <div
      className={`space-y-5 p-5 transition-opacity duration-200 sm:p-6 ${isUpdating ? "opacity-60" : "opacity-100"}`}
    >
      {/* Permite enviar o Pokémon diretamente para o Team Builder ou trocar seu slot */}
      <AddToTeamControl
        detail={detail}
        teamSlots={teamSlots}
        onAssignToTeamSlot={onAssignToTeamSlot}
        onNavigateToTeamBuilder={onNavigateToTeamBuilder}
      />

      {/* Seletor de formas regionais quando a espécie possui variantes de Alola, Galar, Hisui ou Paldea */}
      {detail.regionalForms.length > 1 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5">
          <span className="text-xs font-bold tracking-wide text-zinc-600 uppercase">
            Formas Regionais:
          </span>
          <div className="flex flex-wrap gap-1.5">
            {detail.regionalForms.map((form) => {
              const isSelected = form.slug === detail.slug;
              return (
                <button
                  key={form.slug}
                  type="button"
                  onClick={() => onSelectSlug(form.slug)}
                  aria-pressed={isSelected}
                  className={
                    isSelected
                      ? "rounded-lg bg-[var(--pokedex-red)] px-3 py-1 text-xs font-bold text-white shadow-xs"
                      : "rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition-colors hover:border-[var(--pokedex-red)] hover:text-[var(--pokedex-red)]"
                  }
                >
                  {form.isDefault ? "Forma Padrão" : form.displayName}
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-5 md:grid-cols-[14.5rem_1fr]">
        <div className="flex flex-col items-center justify-between rounded-2xl border-2 border-zinc-200 bg-gradient-to-b from-zinc-50 to-zinc-100 p-4">
          <div className="flex w-full items-center justify-between gap-2">
            <span className="font-mono text-xs font-bold text-zinc-500">
              {formatDexNumber(detail.nationalDexNumber)}
            </span>
            <div className="flex items-center gap-1">
              {regionalBadge ? (
                <span
                  className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold uppercase ${regionalBadge.badgeClass}`}
                >
                  {regionalBadge.label}
                </span>
              ) : null}
              <span className="rounded-md bg-zinc-200/80 px-1.5 py-0.5 text-[10px] font-bold text-zinc-700">
                Gen {generationMeta?.romanNumeral ?? detail.introducedGeneration}
              </span>
            </div>
          </div>

          <div className="relative my-3 flex h-40 w-40 items-center justify-center">
            <div
              className="pointer-events-none absolute inset-4 rounded-full opacity-15 blur-xl"
              style={{ backgroundColor: accentHex }}
              aria-hidden="true"
            />
            <Image
              src={imageSrc}
              alt={detail.displayName}
              width={160}
              height={160}
              className="relative h-36 w-36 object-contain drop-shadow-md"
              onError={() => {
                if (failedPrimarySlug !== detail.slug && detail.fallbackSpriteUrl) {
                  setFailedPrimarySlug(detail.slug);
                }
              }}
            />
          </div>

          <div className="grid w-full grid-cols-2 gap-2 border-t border-zinc-200 pt-2.5 text-center">
            <div className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-500 uppercase">
                <Ruler className="h-3 w-3" aria-hidden="true" />
                Altura
              </span>
              <span className="font-mono text-xs font-bold text-zinc-800">{heightMeters} m</span>
            </div>
            <div className="flex flex-col items-center">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-zinc-500 uppercase">
                <Scale className="h-3 w-3" aria-hidden="true" />
                Peso
              </span>
              <span className="font-mono text-xs font-bold text-zinc-800">{weightKg} kg</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {detail.types.map((type) => (
                <PokemonTypeBadge key={type} type={type} size="md" />
              ))}
            </div>

            {/* Selos informativos (apenas menção) para Mega Evolução, Gigantamax e raridades */}
            {detail.hasMegaEvolution ||
            detail.hasGigantamax ||
            detail.isLegendary ||
            detail.isMythical ||
            detail.isParadox ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {detail.hasMegaEvolution ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-fuchsia-300 bg-fuchsia-50 px-2.5 py-0.5 text-[11px] font-bold text-fuchsia-900">
                    <Sparkles className="h-3 w-3 text-fuchsia-600" aria-hidden="true" />
                    Possui Mega Evolução
                  </span>
                ) : null}

                {detail.hasGigantamax ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-50 px-2.5 py-0.5 text-[11px] font-bold text-rose-900">
                    <Flame className="h-3 w-3 text-rose-600" aria-hidden="true" />
                    Possui forma Gigantamax
                  </span>
                ) : null}

                {detail.isLegendary ? (
                  <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    Lendário
                  </span>
                ) : null}

                {detail.isMythical ? (
                  <span className="rounded-full border border-violet-300 bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-900">
                    Mítico
                  </span>
                ) : null}

                {detail.isParadox ? (
                  <span className="rounded-full border border-cyan-300 bg-cyan-50 px-2.5 py-0.5 text-[11px] font-bold text-cyan-900">
                    Paradox
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <PokemonStatBars stats={detail.stats} bst={detail.bst} />
          </div>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Seções de detalhes do Pokémon"
        className="flex flex-wrap gap-1.5 border-b border-zinc-200 pb-3"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;

          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveTab(tab.id)}
              className={
                isSelected
                  ? "inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-bold text-yellow-300 shadow-xs"
                  : "inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100"
              }
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel">
        {activeTab === "overview" ? (
          <div className="space-y-5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
                  Abilities
                </h3>
                <span className="text-[11px] text-zinc-500">
                  Clique em uma habilidade para ver detalhes
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {detail.abilities.map((ability) => (
                  <button
                    key={`${ability.slot}-${ability.slug}`}
                    type="button"
                    onClick={() =>
                      onSelectEntry({
                        kind: "ability",
                        slug: ability.slug,
                        name: ability.name,
                        isHidden: ability.isHidden,
                      })
                    }
                    onMouseEnter={() => prefetchEntryDetail("ability", ability.slug)}
                    onFocus={() => prefetchEntryDetail("ability", ability.slug)}
                    aria-label={`Ver detalhes da habilidade ${ability.name}`}
                    className={
                      ability.isHidden
                        ? "inline-flex cursor-pointer items-center gap-2 rounded-xl border border-purple-300 bg-purple-50 px-3 py-2 text-xs font-bold text-purple-950 transition-colors hover:border-purple-500 hover:bg-purple-100"
                        : "inline-flex cursor-pointer items-center gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs font-bold text-zinc-800 transition-colors hover:border-[var(--pokedex-red)] hover:bg-red-50 hover:text-[var(--pokedex-red)]"
                    }
                  >
                    <span>{ability.name}</span>
                    {ability.isHidden ? (
                      <span className="rounded-md bg-purple-200 px-1.5 py-0.5 text-[10px] font-extrabold text-purple-900 uppercase">
                        Hidden Ability
                      </span>
                    ) : null}
                    <Info className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </div>

            {detail.evolutionChain ? (
              <EvolutionChainTree
                chain={detail.evolutionChain}
                currentSpeciesSlug={detail.speciesSlug}
                onSelectSpecies={onSelectSlug}
              />
            ) : null}
          </div>
        ) : null}

        {activeTab === "moves" ? (
          <div className="space-y-2">
            <p className="text-[11px] text-zinc-500">
              Clique em qualquer move da lista para ver poder, precisão, PP e efeitos em batalha.
            </p>
            <PokemonMovesPanel
              key={`all-moves-${detail.slug}`}
              moves={detail.moves}
              onSelectMove={onSelectEntry}
            />
          </div>
        ) : null}

        {activeTab === "encounters" ? (
          <PokemonEncountersPanel encounters={detail.encounters} />
        ) : null}

        {activeTab === "generations" ? (
          <PokemonGenerationDiffs
            key={`gen-diffs-${detail.slug}`}
            diffs={detail.generationDifferences}
            currentTypes={detail.types}
            currentAbilities={detail.abilities}
            initialGeneration={initialGeneration}
            onSelectEntry={onSelectEntry}
          />
        ) : null}
      </div>
    </div>
  );
}

// Janela de detalhes completos do Pokémon; fecha ao apertar Esc ou clicar fora
export function PokemonDetailModal({
  slug,
  initialSummary,
  initialGeneration = null,
  teamSlots = null,
  onAssignToTeamSlot = null,
  onSelectSlug,
  onClose,
}) {
  const { detail, isLoading, error, retry } = usePokemonDetail(slug);
  const [inspectedEntry, setInspectedEntry] = useState(null);
  const hasInspectedEntry = inspectedEntry !== null;

  const handleSelectSlug = useCallback(
    (nextSlug) => {
      setInspectedEntry(null);
      onSelectSlug(nextSlug);
    },
    [onSelectSlug],
  );

  // Trava a rolagem da página de fundo enquanto o modal está aberto
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  // Esc fecha primeiro o painel de move/habilidade; se não houver painel aberto, fecha o modal
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key !== "Escape") {
        return;
      }
      if (hasInspectedEntry) {
        setInspectedEntry(null);
        return;
      }
      onClose();
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [hasInspectedEntry, onClose]);

  const titleName =
    detail?.displayName ??
    (initialSummary?.slug === slug ? initialSummary.displayName : slug.toUpperCase());
  const titleDex =
    detail?.nationalDexNumber ??
    (initialSummary?.slug === slug ? initialSummary.nationalDexNumber : null);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/75 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pokemon-detail-modal-title"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] px-4 py-3 text-white sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span aria-hidden="true" className="pokedex-lens h-7 w-7 shrink-0 rounded-full" />
            <div className="min-w-0">
              <h2
                id="pokemon-detail-modal-title"
                className="truncate text-lg font-extrabold tracking-tight text-white sm:text-xl"
              >
                {titleName}
              </h2>
              {titleDex ? (
                <p className="font-mono text-xs font-semibold text-red-100">
                  Pokédex Nacional {formatDexNumber(titleDex)}
                </p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar modal de detalhes"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-red-300/40 bg-[var(--pokedex-red-dark)] text-white transition-colors hover:bg-zinc-950"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="overflow-y-auto">
          {error ? (
            <div className="flex flex-col items-center justify-center gap-3 p-10 text-center">
              <AlertTriangle className="h-8 w-8 text-red-600" aria-hidden="true" />
              <div>
                <p className="text-base font-bold text-zinc-900">
                  Não foi possível carregar os detalhes
                </p>
                <p className="mt-1 text-sm text-zinc-600">{error}</p>
              </div>
              <button
                type="button"
                onClick={retry}
                className="inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-4 py-2 text-sm font-bold text-white hover:bg-[var(--pokedex-red-dark)]"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                <span>Tentar novamente</span>
              </button>
            </div>
          ) : !detail ? (
            <DetailModalSkeleton />
          ) : (
            <PokemonDetailContent
              key={detail.slug}
              detail={detail}
              isUpdating={isLoading}
              initialGeneration={initialGeneration}
              teamSlots={teamSlots}
              onAssignToTeamSlot={onAssignToTeamSlot}
              onNavigateToTeamBuilder={onClose}
              onSelectSlug={handleSelectSlug}
              onSelectEntry={setInspectedEntry}
            />
          )}
        </div>

        {inspectedEntry ? (
          <EntryDetailOverlay
            key={`${inspectedEntry.kind}-${inspectedEntry.slug}`}
            entry={inspectedEntry}
            onClose={() => setInspectedEntry(null)}
          />
        ) : null}
      </div>
    </div>
  );
}
