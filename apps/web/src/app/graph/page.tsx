import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Knowledge Graph" };

export default function GraphPage() {
  return (
    <ComingSoon title="Knowledge Graph">
      Browse Pokémon as linked entities: <code>pkmn:Fire wcd:superEffectiveAgainst pkmn:Grass</code>
      , <code>pkmn:Charmander pkmn:evolvesTo pkmn:Charmeleon</code>. The graph is built by the
      Python service (<code>services/api</code>) and queried with SPARQL. See{" "}
      <code>docs/PLAN.md</code>, milestone 10.
    </ComingSoon>
  );
}
