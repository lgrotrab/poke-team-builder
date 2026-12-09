"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Shield } from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "Pokédex", icon: BookOpen },
  { href: "/team-builder", label: "Team Builder", icon: Shield },
];

const ACTIVE_LINK_CLASS =
  "inline-flex items-center gap-2 rounded-xl border-2 border-yellow-300 bg-zinc-950/90 px-4 py-2 text-sm font-bold text-yellow-300 shadow-inner transition-colors";
const INACTIVE_LINK_CLASS =
  "inline-flex items-center gap-2 rounded-xl border-2 border-red-300/35 bg-[var(--pokedex-red-dark)]/80 px-4 py-2 text-sm font-semibold text-white transition-colors hover:border-white/70 hover:bg-[var(--pokedex-red-deep)]";

// Renderiza os links de navegação mantendo "Pokédex" ativo também nas rotas /pokemon/*
function PokedexNavLinks() {
  const pathname = usePathname();

  return (
    <nav aria-label="Navegação principal" className="flex items-center gap-2">
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/" || pathname.startsWith("/pokemon")
            : pathname.startsWith(item.href);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={isActive ? ACTIVE_LINK_CLASS : INACTIVE_LINK_CLASS}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

// Fallback estático com as mesmas dimensões para pré-renderizar rotas dinâmicas sem layout shift
function PokedexNavFallback() {
  return (
    <nav aria-label="Navegação principal" className="flex items-center gap-2">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <Link key={item.href} href={item.href} className={INACTIVE_LINK_CLASS}>
            <Icon className="h-4 w-4" aria-hidden="true" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

// Barra superior inspirada na Pokédex clássica com lente azul, LEDs coloridos e abas de navegação
export function PokedexHeader() {
  return (
    <header className="sticky top-0 z-30 border-b-4 border-[var(--pokedex-red-deep)] bg-[var(--pokedex-red)] text-white shadow-lg">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        <Link href="/" className="group flex items-center gap-4 focus:outline-none">
          <div className="flex items-start gap-3">
            {/* Lente azul principal da Pokédex clássica */}
            <span
              aria-hidden="true"
              className="pokedex-lens relative block h-11 w-11 shrink-0 rounded-full transition-transform duration-200 group-hover:scale-105 sm:h-12 sm:w-12"
            >
              <span className="absolute top-2 left-2.5 h-2.5 w-2.5 rounded-full bg-white/85" />
            </span>

            {/* Três luzes clássicas: vermelha, amarela e verde */}
            <div className="flex items-center gap-1.5 pt-0.5" aria-hidden="true">
              <span className="pokedex-led h-3 w-3 rounded-full bg-red-400" />
              <span className="pokedex-led h-3 w-3 rounded-full bg-yellow-300" />
              <span className="pokedex-led h-3 w-3 rounded-full bg-emerald-400" />
            </div>
          </div>

          <div className="flex flex-col">
            <span className="text-lg leading-tight font-extrabold tracking-tight text-white sm:text-xl">
              Pokédex Team Builder
            </span>
            <span className="text-xs font-medium text-white">
              Gerações I – IX • Nacional &amp; Formas Regionais
            </span>
          </div>
        </Link>

        {/* Isola usePathname em Suspense para manter o shell estático em rotas dinâmicas */}
        <Suspense fallback={<PokedexNavFallback />}>
          <PokedexNavLinks />
        </Suspense>
      </div>

      <div className="h-1.5 w-full bg-gradient-to-r from-[var(--pokedex-red-deep)] via-red-400/60 to-[var(--pokedex-red-deep)]" />
    </header>
  );
}
