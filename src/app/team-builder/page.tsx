import type { Metadata } from "next";
import { PokedexShell } from "@/components/layout/pokedex-shell";
import { TeamBuilderWorkspace } from "@/components/team-builder/team-builder-workspace";

export const metadata: Metadata = {
  title: "Team Builder | Pokédex Team Builder",
  description:
    "Monte times estratégicos de 6 Pokémon na forma final com análise de fraquezas, cobertura de tipos, BST e persistência local.",
};

export default function TeamBuilderPage() {
  return (
    <PokedexShell>
      <TeamBuilderWorkspace />
    </PokedexShell>
  );
}
