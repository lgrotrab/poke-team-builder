import {
  Bug,
  Circle,
  Crosshair,
  Crown,
  Droplet,
  Eye,
  Flame,
  Gem,
  Ghost,
  Leaf,
  Moon,
  Mountain,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Wind,
  Zap,
} from "lucide-react";
import { POKEMON_TYPE_STYLES } from "@/lib/pokemon-styles";

// Ícone visual correspondente a cada um dos 18 tipos oficiais de Pokémon
const TYPE_ICONS = {
  normal: Circle,
  fire: Flame,
  water: Droplet,
  electric: Zap,
  grass: Leaf,
  ice: Snowflake,
  fighting: Crosshair,
  poison: Skull,
  ground: Mountain,
  flying: Wind,
  psychic: Eye,
  bug: Bug,
  rock: Gem,
  ghost: Ghost,
  dragon: Crown,
  dark: Moon,
  steel: Shield,
  fairy: Sparkles,
};

// Etiqueta colorida para exibir o tipo do Pokémon em inglês, com ícone opcional
export function PokemonTypeBadge({ type, size = "sm", showIcon = false }) {
  const style = POKEMON_TYPE_STYLES[type];
  if (!style) {
    return null;
  }

  const sizeClass = size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs";
  const Icon = showIcon ? TYPE_ICONS[type] : null;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-bold tracking-wide uppercase shadow-xs ${sizeClass} ${style.badgeClass}`}
    >
      {Icon ? <Icon className="h-3 w-3 shrink-0" aria-hidden="true" /> : null}
      <span>{style.label}</span>
    </span>
  );
}
