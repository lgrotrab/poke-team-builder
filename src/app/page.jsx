import { Suspense } from "react";
import { PokedexShell } from "@/components/layout/pokedex-shell";
import { PokedexExplorer } from "@/components/pokedex/pokedex-explorer";
import { PokedexGridSkeleton } from "@/components/pokedex/pokedex-grid-skeleton";
import { getServerPokedexPage } from "@/services/pokemon-server";

// Carrega a primeira página da Pokédex já pronta no servidor; se a PokéAPI falhar,
// o navegador busca automaticamente sem quebrar a página
async function PokedexInitialSection() {
  const initialData = await getServerPokedexPage(1, 24, "", null, null, false).catch(() => null);
  return <PokedexExplorer initialData={initialData} />;
}

export default function HomePage() {
  return (
    <PokedexShell>
      {/* Mostra esqueletos de carregamento enquanto a primeira página chega do servidor */}
      <Suspense fallback={<PokedexGridSkeleton count={12} />}>
        <PokedexInitialSection />
      </Suspense>
    </PokedexShell>
  );
}
