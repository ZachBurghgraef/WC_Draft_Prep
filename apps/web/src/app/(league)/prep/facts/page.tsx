import type { Metadata } from "next";
import { BOTH_SIDES, type Side } from "@/components/team-label";
import { currentMatchup } from "@/lib/prep/matchup";
import { speedRow } from "@/lib/speed";
import { Card } from "../card";
import { BaseStats } from "./base-stats";
import { SpeedTiers } from "./speed-tiers";
import { TypeCharts } from "./type-charts";

export const metadata: Metadata = { title: "Matchup Facts" };

export default function FactsPage() {
  const matchup = currentMatchup();
  const speeds = BOTH_SIDES.flatMap((side) =>
    matchup[side].species.map((s) => speedRow(matchup.format, side, s.name)),
  );
  const typeChartOf = (side: Side) => ({
    pokemon: matchup[side].species.map(({ name, sprite }) => ({ name, sprite })),
    rows: matchup[side].typeRows,
  });
  const statsOf = (side: Side) =>
    matchup[side].species.map(({ name, sprite, baseStats }) => ({ name, sprite, baseStats }));
  return (
    <div className="space-y-10">
      <Card
        title="How fast each Pokémon can be"
        intro="Where two bars overlap, either Pokémon could move first. Click one of yours at a speed to give it that speed. Assigned speeds reset when you leave this tab."
      >
        <SpeedTiers rows={speeds} />
      </Card>
      <TypeCharts you={typeChartOf("you")} opponent={typeChartOf("opponent")} />
      <BaseStats you={statsOf("you")} opponent={statsOf("opponent")} />
    </div>
  );
}
