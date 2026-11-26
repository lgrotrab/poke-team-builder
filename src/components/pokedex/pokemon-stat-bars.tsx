import { MAX_BASE_STAT, STAT_ROWS, getStatBarColorClass } from "@/lib/pokemon-styles";
import type { PokemonStats } from "@/types/pokemon";

interface PokemonStatBarsProps {
  stats: PokemonStats;
  bst: number;
}

export function PokemonStatBars({ stats, bst }: PokemonStatBarsProps) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-semibold tracking-wide text-zinc-500 uppercase">
        <span>Status Base</span>
        <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[11px] font-bold text-yellow-300">
          BST {bst}
        </span>
      </div>

      <div className="space-y-1">
        {STAT_ROWS.map((row) => {
          const value = stats[row.key];
          const widthPercent = Math.min(100, Math.round((value / MAX_BASE_STAT) * 100));
          const barColor = getStatBarColorClass(value);

          return (
            <div key={row.key} className="grid grid-cols-[2.25rem_1.85rem_1fr] items-center gap-2">
              <span className="font-mono text-[11px] font-bold text-zinc-500" title={row.fullLabel}>
                {row.shortLabel}
              </span>
              <span className="text-right font-mono text-xs font-semibold text-zinc-800">
                {value}
              </span>
              <div
                className="h-2 overflow-hidden rounded-full bg-zinc-200"
                role="progressbar"
                aria-label={`${row.fullLabel}: ${value}`}
                aria-valuenow={value}
                aria-valuemin={0}
                aria-valuemax={MAX_BASE_STAT}
              >
                <div
                  className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                  style={{ width: `${widthPercent}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
