import type { GenerationId, PokemonSummary, PokemonTypeName } from "@/types/pokemon";

export type CoreSlotRole = "water" | "fire" | "grass" | "coverage" | "random";

export type TeamBuilderMode = "optimized" | "random";

export type AttackerProfile = "physical" | "special" | "mixed";

export interface TeamBuilderOptions {
  mode: TeamBuilderMode;
  generation: GenerationId;
  onlyNewInGeneration: boolean;
  includeSpecial: boolean;
  limitOneStarter: boolean;
  fixedStarterSlug: string | null;
}

export interface TeamSlotState {
  slotIndex: number;
  role: CoreSlotRole;
  locked: boolean;
  selectedIndex: number;
  recommendations: PokemonSummary[];
}

export interface TypeDefenseSummary {
  type: PokemonTypeName;
  weakCount: number;
  resistCount: number;
  immuneCount: number;
  netScore: number;
}

export interface TeamAnalysis {
  defensiveMatrix: TypeDefenseSummary[];
  uncoveredWeaknesses: PokemonTypeName[];
  offensiveCoverage: PokemonTypeName[];
  averageBst: number;
  physicalCount: number;
  specialCount: number;
  mixedCount: number;
}

export interface PersistedTeamSlot {
  slotIndex: number;
  role: CoreSlotRole;
  locked: boolean;
  selectedIndex: number;
  recommendationSlugs: string[];
}

export interface PersistedTeamBuilderState {
  version: 1;
  options: TeamBuilderOptions;
  slots: PersistedTeamSlot[];
  updatedAt: string;
}
