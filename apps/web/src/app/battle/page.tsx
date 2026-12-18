import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Battle" };

export default function BattlePage() {
  return (
    <ComingSoon title="Battle">
      League matches on the Pokémon Showdown client. How Showdown is integrated (embedded client,
      own server, or linking out) is being worked out separately; this page is a placeholder.
    </ComingSoon>
  );
}
