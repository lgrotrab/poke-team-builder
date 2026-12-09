"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Flame,
  GitBranch,
  Info,
  Layers,
  MapPin,
  Ruler,
  Scale,
  Sparkles,
  Swords,
} from "lucide-react";
import { GENERATION_BY_ID } from "@/lib/generations";
import { POKEMON_TYPE_STYLES, REGIONAL_BADGE_STYLES, formatDexNumber } from "@/lib/pokemon-styles";
import { prefetchEntryDetail, prefetchPokemonDetail } from "@/lib/use-pokemon-details";
import { AbilityAccordionList } from "@/components/pokedex/ability-accordion-list";
import { AddToTeamControl } from "@/components/pokedex/add-to-team-control";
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

// Núcleo visual de detalhes do Pokémon reutilizado na página dedicada (/pokemon/[slug]) e no modal do Team Builder
export function PokemonDetailContent({
  detail,
  mode = "modal",
  isUpdating = false,
  initialTab = "overview",
  initialGeneration = null,
  teamSlots = null,
  onAssignToTeamSlot = null,
  onNavigateToTeamBuilder = null,
  onSelectSlug = null,
  onSelectEntry = null,
  buildPokemonHref = null,
  onTabChange = null,
  onGenerationChange = null,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [failedPrimarySlug, setFailedPrimarySlug] = useState(null);

  const isPageMode = mode === "page";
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

  const handleSelectTab = (tabId) => {
    setActiveTab(tabId);
    onTabChange?.(tabId);
  };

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
              const formLabel = form.isDefault ? "Forma Padrão" : form.displayName;
              const formClass = isSelected
                ? "rounded-lg bg-[var(--pokedex-red)] px-3 py-1 text-xs font-bold text-white shadow-xs"
                : "rounded-lg border border-zinc-300 bg-white px-3 py-1 text-xs font-semibold text-zinc-700 transition-colors hover:border-[var(--pokedex-red)] hover:text-[var(--pokedex-red)]";

              return isPageMode && buildPokemonHref ? (
                <Link
                  key={form.slug}
                  href={buildPokemonHref(form.slug)}
                  aria-current={isSelected ? "page" : undefined}
                  onMouseEnter={() => prefetchPokemonDetail(form.slug)}
                  onFocus={() => prefetchPokemonDetail(form.slug)}
                  className={formClass}
                >
                  {formLabel}
                </Link>
              ) : (
                <button
                  key={form.slug}
                  type="button"
                  onClick={() => onSelectSlug?.(form.slug)}
                  aria-pressed={isSelected}
                  className={`cursor-pointer ${formClass}`}
                >
                  {formLabel}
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
              priority={isPageMode}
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
              onClick={() => handleSelectTab(tab.id)}
              className={
                isSelected
                  ? "inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-zinc-900 px-3.5 py-2 text-xs font-bold text-yellow-300 shadow-xs"
                  : "inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-xs font-semibold text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100"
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
                  {isPageMode
                    ? "Clique em uma habilidade para expandir os detalhes"
                    : "Clique em uma habilidade para ver detalhes"}
                </span>
              </div>

              {isPageMode ? (
                <AbilityAccordionList
                  key={`abilities-${detail.slug}`}
                  abilities={detail.abilities}
                />
              ) : (
                <div className="flex flex-wrap gap-2">
                  {detail.abilities.map((ability) => (
                    <button
                      key={`${ability.slot}-${ability.slug}`}
                      type="button"
                      onClick={() =>
                        onSelectEntry?.({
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
              )}
            </div>

            {detail.evolutionChain ? (
              <EvolutionChainTree
                chain={detail.evolutionChain}
                currentSpeciesSlug={detail.speciesSlug}
                mode={mode}
                buildSpeciesHref={buildPokemonHref}
                onSelectSpecies={onSelectSlug}
              />
            ) : null}
          </div>
        ) : null}

        {activeTab === "moves" ? (
          <div className="space-y-2">
            <p className="text-[11px] text-zinc-500">
              {isPageMode
                ? "Clique em qualquer move da lista para expandir poder, precisão, PP e efeitos em batalha."
                : "Clique em qualquer move da lista para ver poder, precisão, PP e efeitos em batalha."}
            </p>
            <PokemonMovesPanel
              key={`all-moves-${detail.slug}`}
              moves={detail.moves}
              interactionMode={isPageMode ? "inline" : "modal"}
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
            interactionMode={isPageMode ? "inline" : "modal"}
            onGenerationChange={onGenerationChange}
            onSelectEntry={onSelectEntry}
          />
        ) : null}
      </div>
    </div>
  );
}
