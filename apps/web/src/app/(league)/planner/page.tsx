import type { Metadata } from "next";
import { listDraftableSpecies, typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { DraftPlanner } from "./draft-planner";

export const metadata: Metadata = { title: "Draft Planner" };

export default function PlannerPage() {
  // Until Seasons exist (M1), the planner uses the default format.
  const format = getFormat();
  const species = listDraftableSpecies(format);
  const { types, chart } = typeChart(format);
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Draft Planner</h1>
        <p className="text-sm text-muted">
          Add Pokémon to your board to see how the team holds up defensively against each attacking
          type. Point budgets and league tiers will plug in here once the league data model lands.
        </p>
      </header>
      <DraftPlanner species={species} types={types} chart={chart} />
    </section>
  );
}
