import { Suspense } from "react";
import { notFound } from "next/navigation";
import { PokeApiError, getServerPokemonDetail } from "@/lib/pokeapi";
import { isValidPokemonSlug, parsePokemonDetailSearchParams } from "@/lib/pokemon-routes";
import { formatDexNumber } from "@/lib/pokemon-styles";
import {
  PokemonDetailErrorState,
  PokemonDetailPageSkeleton,
  PokemonDetailPageView,
} from "@/components/pokedex/pokemon-detail-page";

// Gera título e descrição dinâmicos aproveitando o cache em camadas (use cache + React.cache)
export async function generateMetadata({ params }) {
  const { slug } = await params;

  if (!isValidPokemonSlug(slug)) {
    return {
      title: "Pokémon não encontrado | Pokédex Team Builder",
      description: "O Pokémon solicitado não foi encontrado na Pokédex.",
      robots: { index: false, follow: false },
    };
  }

  try {
    const detail = await getServerPokemonDetail(slug);
    const dexNumber = formatDexNumber(detail.nationalDexNumber);
    const typesText = detail.types.join(" / ");

    return {
      title: `${detail.displayName} (${dexNumber}) | Pokédex Team Builder`,
      description: `Confira status base (BST ${detail.bst}), tipos (${typesText}), abilities, moves, linha evolutiva e locais de captura de ${detail.displayName} (${dexNumber}) na Pokédex.`,
    };
  } catch (error) {
    if (error instanceof PokeApiError && error.status === 404) {
      return {
        title: "Pokémon não encontrado | Pokédex Team Builder",
        description: "O Pokémon solicitado não foi encontrado na Pokédex.",
        robots: { index: false, follow: false },
      };
    }

    return {
      title: "Detalhes do Pokémon | Pokédex Team Builder",
      description:
        "Consulte status base, tipagem, abilities, moves, linha evolutiva e locais de captura na Pokédex.",
    };
  }
}

// Carrega o Pokémon no servidor dentro da fronteira de Suspense para manter o shell estático leve
async function PokemonDetailServerSection({ params, searchParams }) {
  const [{ slug }, resolvedSearchParams] = await Promise.all([params, searchParams]);

  if (!isValidPokemonSlug(slug)) {
    notFound();
  }

  const routeContext = parsePokemonDetailSearchParams(resolvedSearchParams);

  let detail = null;
  let isNotFound = false;
  let loadErrorMessage = null;

  try {
    detail = await getServerPokemonDetail(slug);
  } catch (error) {
    if (error instanceof PokeApiError && error.status === 404) {
      isNotFound = true;
    } else {
      loadErrorMessage =
        error instanceof Error
          ? error.message
          : "Não foi possível carregar os detalhes deste Pokémon no momento.";
    }
  }

  // Invoca notFound() fora do try/catch para não capturar o erro interno de interrupção do Next.js
  if (isNotFound || (!detail && !loadErrorMessage)) {
    notFound();
  }

  if (loadErrorMessage) {
    return (
      <PokemonDetailErrorState
        slug={slug}
        message={loadErrorMessage}
        returnHref={routeContext.returnHref}
        returnOrigin={routeContext.returnOrigin}
      />
    );
  }

  return (
    <PokemonDetailPageView
      key={detail.slug}
      detail={detail}
      initialTab={routeContext.tab}
      initialGeneration={routeContext.generation}
      returnHref={routeContext.returnHref}
      returnOrigin={routeContext.returnOrigin}
      hasExplicitOrigin={routeContext.hasExplicitOrigin}
    />
  );
}

export default function PokemonDetailRoutePage({ params, searchParams }) {
  return (
    <Suspense fallback={<PokemonDetailPageSkeleton />}>
      <PokemonDetailServerSection params={params} searchParams={searchParams} />
    </Suspense>
  );
}
