"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PokedexPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  isLoading: boolean;
  onPageChange: (page: number) => void;
  onPrefetchPage?: (page: number) => void;
}

function buildPageWindow(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const pages: Array<number | "ellipsis"> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    pages.push("ellipsis");
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }

  if (windowEnd < totalPages - 1) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);
  return pages;
}

export function PokedexPagination({
  page,
  totalPages,
  totalItems,
  pageSize,
  isLoading,
  onPageChange,
  onPrefetchPage,
}: PokedexPaginationProps) {
  if (totalItems === 0 || totalPages <= 1) {
    return null;
  }

  const startItem = (page - 1) * pageSize + 1;
  const endItem = Math.min(page * pageSize, totalItems);
  const pageItems = buildPageWindow(page, totalPages);

  return (
    <nav
      aria-label="Paginação da Pokédex"
      className="flex flex-col items-center justify-between gap-4 rounded-2xl border-2 border-zinc-200 bg-white px-4 py-3.5 shadow-sm sm:flex-row"
    >
      <p className="text-xs font-medium text-zinc-600">
        Exibindo{" "}
        <span className="font-bold text-zinc-900">
          {startItem}–{endItem}
        </span>{" "}
        de <span className="font-bold text-zinc-900">{totalItems.toLocaleString("pt-BR")}</span>{" "}
        Pokémon
      </p>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1 || isLoading}
          onClick={() => onPageChange(page - 1)}
          onMouseEnter={() => onPrefetchPage?.(page - 1)}
          onFocus={() => onPrefetchPage?.(page - 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition-colors hover:border-[var(--pokedex-red)] hover:text-[var(--pokedex-red)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span>Anterior</span>
        </button>

        <div className="hidden items-center gap-1 sm:flex">
          {pageItems.map((item, idx) =>
            item === "ellipsis" ? (
              <span key={`ellipsis-${idx}`} className="px-2 text-xs font-bold text-zinc-400">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                disabled={isLoading}
                aria-current={item === page ? "page" : undefined}
                onClick={() => onPageChange(item)}
                onMouseEnter={() => onPrefetchPage?.(item)}
                onFocus={() => onPrefetchPage?.(item)}
                className={
                  item === page
                    ? "min-w-8 rounded-xl bg-[var(--pokedex-red)] px-2.5 py-1.5 font-mono text-xs font-bold text-white shadow-xs"
                    : "min-w-8 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-zinc-700 transition-colors hover:border-[var(--pokedex-red)] hover:bg-white hover:text-[var(--pokedex-red)]"
                }
              >
                {item}
              </button>
            ),
          )}
        </div>

        <span className="px-2 font-mono text-xs font-bold text-zinc-700 sm:hidden">
          {page} / {totalPages}
        </span>

        <button
          type="button"
          disabled={page >= totalPages || isLoading}
          onClick={() => onPageChange(page + 1)}
          onMouseEnter={() => onPrefetchPage?.(page + 1)}
          onFocus={() => onPrefetchPage?.(page + 1)}
          className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-bold text-zinc-800 transition-colors hover:border-[var(--pokedex-red)] hover:text-[var(--pokedex-red)] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <span>Próxima</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
