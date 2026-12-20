import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Battle" };

export default function BattlePage() {
  return (
    <ComingSoon title="Battle">
      League matches will run on our own Pokémon Showdown server, played from the official{" "}
      <a href="https://play.pokemonshowdown.com" className="text-accent underline">
        Showdown client
      </a>
      . Spectators will get a live calc panel here. See <code>docs/PLAN.md</code>, milestone 3.
    </ComingSoon>
  );
}
