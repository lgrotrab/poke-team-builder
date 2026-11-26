import { PokedexHeader } from "@/components/layout/pokedex-header";

// Moldura padrão compartilhada por todas as páginas (cabeçalho, área principal e rodapé)
export function PokedexShell({ children }) {
  return (
    <div className="flex min-h-screen flex-col bg-zinc-100 text-zinc-900">
      <PokedexHeader />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

      <footer className="mt-10 border-t-4 border-[var(--pokedex-red)] bg-zinc-900 text-zinc-300">
        <div className="mx-auto flex w-full max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-hidden="true" />
            <span className="font-semibold text-white">Pokédex Team Builder</span>
            <span className="text-zinc-500">•</span>
            <span>Interface em PT-BR • Dados oficiais em inglês via PokéAPI v2</span>
          </div>
          <p className="text-zinc-400">
            Pokémon e seus nomes são marcas registradas de Nintendo / Creatures Inc. / GAME FREAK.
          </p>
        </div>
      </footer>
    </div>
  );
}
