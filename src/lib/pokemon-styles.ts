import type { PokemonStats, PokemonTypeName, RegionalFormKey } from "@/types/pokemon";

export interface TypeStyleConfig {
  label: string;
  badgeClass: string;
  pillInactiveClass: string;
  accentHex: string;
}

export const POKEMON_TYPE_STYLES: Record<PokemonTypeName, TypeStyleConfig> = {
  normal: {
    label: "Normal",
    badgeClass: "bg-stone-500 text-white border-stone-600",
    pillInactiveClass: "border-stone-300 text-stone-700 hover:bg-stone-100",
    accentHex: "#78716c",
  },
  fire: {
    label: "Fire",
    badgeClass: "bg-orange-500 text-white border-orange-600",
    pillInactiveClass: "border-orange-300 text-orange-700 hover:bg-orange-50",
    accentHex: "#f97316",
  },
  water: {
    label: "Water",
    badgeClass: "bg-sky-500 text-white border-sky-600",
    pillInactiveClass: "border-sky-300 text-sky-700 hover:bg-sky-50",
    accentHex: "#0ea5e9",
  },
  electric: {
    label: "Electric",
    badgeClass: "bg-amber-400 text-zinc-950 border-amber-500",
    pillInactiveClass: "border-amber-300 text-amber-800 hover:bg-amber-50",
    accentHex: "#fbbf24",
  },
  grass: {
    label: "Grass",
    badgeClass: "bg-emerald-500 text-white border-emerald-600",
    pillInactiveClass: "border-emerald-300 text-emerald-700 hover:bg-emerald-50",
    accentHex: "#10b981",
  },
  ice: {
    label: "Ice",
    badgeClass: "bg-cyan-400 text-zinc-950 border-cyan-500",
    pillInactiveClass: "border-cyan-300 text-cyan-800 hover:bg-cyan-50",
    accentHex: "#22d3ee",
  },
  fighting: {
    label: "Fighting",
    badgeClass: "bg-red-700 text-white border-red-800",
    pillInactiveClass: "border-red-300 text-red-800 hover:bg-red-50",
    accentHex: "#b91c1c",
  },
  poison: {
    label: "Poison",
    badgeClass: "bg-purple-600 text-white border-purple-700",
    pillInactiveClass: "border-purple-300 text-purple-700 hover:bg-purple-50",
    accentHex: "#9333ea",
  },
  ground: {
    label: "Ground",
    badgeClass: "bg-amber-700 text-white border-amber-800",
    pillInactiveClass: "border-amber-400 text-amber-900 hover:bg-amber-50",
    accentHex: "#b45309",
  },
  flying: {
    label: "Flying",
    badgeClass: "bg-indigo-400 text-white border-indigo-500",
    pillInactiveClass: "border-indigo-300 text-indigo-700 hover:bg-indigo-50",
    accentHex: "#818cf8",
  },
  psychic: {
    label: "Psychic",
    badgeClass: "bg-pink-500 text-white border-pink-600",
    pillInactiveClass: "border-pink-300 text-pink-700 hover:bg-pink-50",
    accentHex: "#ec4899",
  },
  bug: {
    label: "Bug",
    badgeClass: "bg-lime-600 text-white border-lime-700",
    pillInactiveClass: "border-lime-300 text-lime-800 hover:bg-lime-50",
    accentHex: "#65a30d",
  },
  rock: {
    label: "Rock",
    badgeClass: "bg-yellow-700 text-white border-yellow-800",
    pillInactiveClass: "border-yellow-400 text-yellow-900 hover:bg-yellow-50",
    accentHex: "#a16207",
  },
  ghost: {
    label: "Ghost",
    badgeClass: "bg-violet-700 text-white border-violet-800",
    pillInactiveClass: "border-violet-300 text-violet-800 hover:bg-violet-50",
    accentHex: "#6d28d9",
  },
  dragon: {
    label: "Dragon",
    badgeClass: "bg-indigo-700 text-white border-indigo-800",
    pillInactiveClass: "border-indigo-400 text-indigo-800 hover:bg-indigo-50",
    accentHex: "#4338ca",
  },
  dark: {
    label: "Dark",
    badgeClass: "bg-zinc-800 text-white border-zinc-900",
    pillInactiveClass: "border-zinc-400 text-zinc-800 hover:bg-zinc-100",
    accentHex: "#27272a",
  },
  steel: {
    label: "Steel",
    badgeClass: "bg-slate-500 text-white border-slate-600",
    pillInactiveClass: "border-slate-300 text-slate-700 hover:bg-slate-100",
    accentHex: "#64748b",
  },
  fairy: {
    label: "Fairy",
    badgeClass: "bg-rose-400 text-zinc-950 border-rose-500",
    pillInactiveClass: "border-rose-300 text-rose-700 hover:bg-rose-50",
    accentHex: "#fb7185",
  },
};

export const REGIONAL_BADGE_STYLES: Record<RegionalFormKey, { label: string; badgeClass: string }> =
  {
    alola: {
      label: "Alola",
      badgeClass: "bg-amber-100 text-amber-900 border-amber-300",
    },
    galar: {
      label: "Galar",
      badgeClass: "bg-indigo-100 text-indigo-900 border-indigo-300",
    },
    hisui: {
      label: "Hisui",
      badgeClass: "bg-teal-100 text-teal-900 border-teal-300",
    },
    paldea: {
      label: "Paldea",
      badgeClass: "bg-rose-100 text-rose-900 border-rose-300",
    },
  };

export interface StatRowMeta {
  key: keyof PokemonStats;
  shortLabel: string;
  fullLabel: string;
}

export const STAT_ROWS: readonly StatRowMeta[] = [
  { key: "hp", shortLabel: "HP", fullLabel: "HP" },
  { key: "attack", shortLabel: "ATK", fullLabel: "Attack" },
  { key: "defense", shortLabel: "DEF", fullLabel: "Defense" },
  { key: "specialAttack", shortLabel: "SPA", fullLabel: "Sp. Atk" },
  { key: "specialDefense", shortLabel: "SPD", fullLabel: "Sp. Def" },
  { key: "speed", shortLabel: "SPE", fullLabel: "Speed" },
] as const;

export const MAX_BASE_STAT = 200;

export function getStatBarColorClass(value: number): string {
  if (value >= 120) {
    return "bg-sky-500";
  }
  if (value >= 90) {
    return "bg-emerald-500";
  }
  if (value >= 60) {
    return "bg-amber-400";
  }
  return "bg-red-500";
}

export function formatDexNumber(dexNumber: number): string {
  return `#${String(dexNumber).padStart(4, "0")}`;
}
