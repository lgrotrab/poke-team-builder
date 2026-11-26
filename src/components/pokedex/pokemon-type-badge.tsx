import { POKEMON_TYPE_STYLES } from "@/lib/pokemon-styles";
import type { PokemonTypeName } from "@/types/pokemon";

interface PokemonTypeBadgeProps {
  type: PokemonTypeName;
  size?: "sm" | "md";
}

export function PokemonTypeBadge({ type, size = "sm" }: PokemonTypeBadgeProps) {
  const style = POKEMON_TYPE_STYLES[type];
  const sizeClass = size === "sm" ? "px-2.5 py-0.5 text-[11px]" : "px-3 py-1 text-xs";

  return (
    <span
      className={`inline-flex items-center rounded-full border font-bold tracking-wide uppercase shadow-xs ${sizeClass} ${style.badgeClass}`}
    >
      {style.label}
    </span>
  );
}
