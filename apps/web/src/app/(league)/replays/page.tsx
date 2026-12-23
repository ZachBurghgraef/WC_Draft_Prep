import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Replays" };

export default function ReplaysPage() {
  return (
    <ComingSoon title="Replays">
      Submit a Showdown replay link to parse it into per-Pokémon stats (KOs, damage, switches) and
      play it back with annotations. See <code>docs/PLAN.md</code>, milestone 6.
    </ComingSoon>
  );
}
