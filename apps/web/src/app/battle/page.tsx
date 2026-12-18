import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Battle" };

export default function BattlePage() {
  return (
    <ComingSoon title="Battle">
      Season 1 matches are played on the main{" "}
      <a href="https://play.pokemonshowdown.com" className="text-accent underline">
        Pokémon Showdown
      </a>{" "}
      server. Share your replay link afterwards and it shows up on the Replays page.
    </ComingSoon>
  );
}
