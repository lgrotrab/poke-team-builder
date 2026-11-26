import { Suspense } from "react";
import { PokedexShell } from "@/components/layout/pokedex-shell";
import { PokedexExplorer } from "@/components/pokedex/pokedex-explorer";
import { PokedexGridSkeleton } from "@/components/pokedex/pokedex-grid-skeleton";
import { getServerPokedexPage } from "@/services/pokemon-server";

async function PokedexInitialSection() {
  const initialData = await getServerPokedexPage(1, 24, "", null, null).catch(() => null);
  return <PokedexExplorer initialData={initialData} />;
}

export default function HomePage() {
  return (
    <PokedexShell>
      <Suspense fallback={<PokedexGridSkeleton count={12} />}>
        <PokedexInitialSection />
      </Suspense>
    </PokedexShell>
  );
}
