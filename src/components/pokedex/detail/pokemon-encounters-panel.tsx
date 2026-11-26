import { MapPin } from "lucide-react";
import type { EncounterLocation } from "@/types/pokemon";

interface PokemonEncountersPanelProps {
  encounters: EncounterLocation[];
}

export function PokemonEncountersPanel({ encounters }: PokemonEncountersPanelProps) {
  if (encounters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50 p-8 text-center">
        <MapPin className="h-7 w-7 text-zinc-400" aria-hidden="true" />
        <p className="text-sm font-semibold text-zinc-700">
          Não há localização conhecida no momento
        </p>
        <p className="max-w-md text-xs text-zinc-500">
          Este Pokémon pode ser obtido apenas por evolução, troca, evento especial ou ainda não
          possui áreas de captura catalogadas na PokéAPI.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold tracking-wider text-zinc-500 uppercase">
          Locais de Captura
        </h3>
        <span className="text-xs font-medium text-zinc-500">
          {encounters.length} {encounters.length === 1 ? "local encontrado" : "locais encontrados"}
        </span>
      </div>

      <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
        {encounters.map((location) => (
          <li
            key={location.areaSlug}
            className="rounded-xl border border-zinc-200 bg-white p-3 shadow-2xs"
          >
            <div className="flex items-start gap-2">
              <MapPin
                className="mt-0.5 h-4 w-4 shrink-0 text-[var(--pokedex-red)]"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-bold text-zinc-900">{location.areaName}</p>
                <div className="flex flex-wrap gap-1">
                  {location.versions.map((version) => (
                    <span
                      key={version}
                      className="rounded-md border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-[11px] font-semibold text-zinc-700"
                    >
                      {version}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
