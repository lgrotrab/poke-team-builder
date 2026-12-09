import Link from "next/link";
import { ArrowLeft, SearchX } from "lucide-react";

// Tela 404 estilizada no tema clássico da Pokédex, reutilizada na rota /pokemon/[slug] e no 404 global
export function PokemonNotFoundView({
  title = "Pokémon não encontrado",
  description = "Não encontramos nenhum registro na Pokédex com esse identificador. Verifique o endereço ou volte para explorar a Pokédex completa.",
}) {
  return (
    <section className="mx-auto max-w-2xl overflow-hidden rounded-2xl border-4 border-[var(--pokedex-red-deep)] bg-white shadow-lg">
      <div className="flex items-center justify-between gap-3 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] px-5 py-3.5 text-white">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="pokedex-lens h-7 w-7 shrink-0 rounded-full" />
          <span className="font-mono text-xs font-extrabold tracking-wider text-red-100 uppercase">
            Erro 404 • Registro Inexistente
          </span>
        </div>

        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-red-300" />
          <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-yellow-300" />
          <span className="pokedex-led h-2.5 w-2.5 rounded-full bg-emerald-400" />
        </div>
      </div>

      <div className="flex flex-col items-center gap-4 px-6 py-12 text-center">
        <span className="inline-flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-zinc-200 bg-zinc-50 text-[var(--pokedex-red)]">
          <SearchX className="h-8 w-8" aria-hidden="true" />
        </span>

        <div className="space-y-1.5">
          <h1 className="text-xl font-extrabold tracking-tight text-zinc-900 sm:text-2xl">
            {title}
          </h1>
          <p className="max-w-md text-sm text-zinc-600">{description}</p>
        </div>

        <Link
          href="/"
          className="mt-2 inline-flex items-center gap-2 rounded-xl bg-[var(--pokedex-red)] px-5 py-2.5 text-sm font-extrabold text-white shadow-xs transition-colors hover:bg-[var(--pokedex-red-dark)]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Voltar para a Pokédex</span>
        </Link>
      </div>
    </section>
  );
}
