import type { Metadata } from "next";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Prep Sheet" };

export default function PrepPage() {
  return (
    <ComingSoon title="Prep Sheet">
      During a season, pick your weekly opponent and get their roster, likely sets, speed tiers,
      threats to your team, and a damage calc shortcut panel. Analysis jobs run on the Python
      service; see <code>docs/PLAN.md</code>, milestone 3.
    </ComingSoon>
  );
}
