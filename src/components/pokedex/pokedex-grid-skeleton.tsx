interface PokedexGridSkeletonProps {
  count?: number;
}

export function PokedexGridSkeleton({ count = 12 }: PokedexGridSkeletonProps) {
  return (
    <div
      aria-label="Carregando Pokémon"
      aria-busy="true"
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
    >
      {Array.from({ length: count }, (_, index) => (
        <div
          key={index}
          className="overflow-hidden rounded-2xl border-2 border-zinc-200 bg-white p-4 shadow-sm"
        >
          <div className="flex items-center justify-between">
            <div className="h-3.5 w-14 animate-pulse rounded bg-zinc-200" />
            <div className="h-4 w-12 animate-pulse rounded bg-zinc-200" />
          </div>

          <div className="my-3 h-36 animate-pulse rounded-xl bg-zinc-100" />

          <div className="space-y-2">
            <div className="h-5 w-32 animate-pulse rounded bg-zinc-200" />
            <div className="flex gap-1.5">
              <div className="h-5 w-16 animate-pulse rounded-full bg-zinc-200" />
              <div className="h-5 w-16 animate-pulse rounded-full bg-zinc-100" />
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-zinc-100 pt-3">
            {Array.from({ length: 6 }, (_, statIdx) => (
              <div key={statIdx} className="h-2 w-full animate-pulse rounded-full bg-zinc-100" />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
