import { PokemonNotFoundView } from "@/components/pokedex/pokemon-not-found-view";

export default function GlobalNotFoundPage() {
  return (
    <PokemonNotFoundView
      title="Página não encontrada"
      description="O endereço solicitado não existe ou o Pokémon informado não foi encontrado na Pokédex."
    />
  );
}
