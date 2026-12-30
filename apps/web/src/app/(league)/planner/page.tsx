import type { Metadata } from "next";
import { Suspense } from "react";
import { DraftTabs } from "@/app/(league)/draft/tabs";
import { baseStatsById, listDraftableSpecies, typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { limitsOf } from "@/lib/season/draft-rules";
import { currentSeason, myBoards, seasonMons } from "@/lib/season/load";
import { DraftPlanner } from "./draft-planner";

export const metadata: Metadata = { title: "Draft Planner" };

export default function PlannerPage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Draft Planner</h1>
      <DraftTabs current="/planner" />
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Planner />
      </Suspense>
    </section>
  );
}

async function Planner() {
  const season = await currentSeason();
  const format = getFormat(season?.format_id);
  const { types, chart } = typeChart(format);
  const facts = { types, chart, stats: baseStatsById(format), formatId: format.id };
  if (!season) {
    // Nothing to spend or save yet, but the type coverage still works.
    const mons = listDraftableSpecies(format).map((s) => ({
      ...s,
      points: null,
      teraPoints: null,
      banned: false,
    }));
    return (
      <>
        <p className="text-sm text-muted">
          Add Pokémon to see how the team holds up against each attacking type. Point values and
          saved boards arrive when an admin sets up the season.
        </p>
        <DraftPlanner
          seasonId={null}
          mons={mons}
          boards={[]}
          limits={{ rosterSize: 8, pointBudget: null, teraCaptains: 0, teraBudget: 0 }}
          {...facts}
        />
      </>
    );
  }
  const [mons, boards] = await Promise.all([seasonMons(season), myBoards(season)]);
  return (
    <>
      <p className="text-sm text-muted">
        Plan {season.settings.roster_size} Pokémon within {season.settings.point_budget} points for{" "}
        {season.name}, and see how the team holds up against each attacking type. Only you can see
        your boards. They show up on the Draft Board too.
      </p>
      <DraftPlanner
        seasonId={season.id}
        mons={mons}
        boards={boards}
        limits={limitsOf(season.settings)}
        {...facts}
      />
    </>
  );
}
