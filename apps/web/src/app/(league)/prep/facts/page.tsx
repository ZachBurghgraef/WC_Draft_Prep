import type { Metadata } from "next";
import { BOTH_SIDES, type Side } from "@/components/team-label";
import { currentMatchup } from "@/lib/prep/matchup";
import { rosterThreats, type Threat } from "@/lib/prep/threats";
import { speedRow } from "@/lib/speed";
import { Card } from "../card";
import { BaseStats } from "./base-stats";
import { MoveDialogProvider } from "./move-dialog";
import { Pins } from "./pins";
import { SpeedTiers } from "./speed-tiers";
import { StabCoverageTables } from "./stab-coverage";
import { TypeCharts } from "./type-charts";

export const metadata: Metadata = { title: "Matchup Facts" };

/** Worked out once per build, because the Rosters are samples. */
async function threatsOfBoth() {
  "use cache";
  const { format, you, opponent } = currentMatchup();
  const [yours, theirs] = await Promise.all([
    rosterThreats(format, you.species, opponent.species),
    rosterThreats(format, opponent.species, you.species),
  ]);
  return { you: yours, opponent: theirs };
}

/** Only what the browser needs to show a Pokémon's Pins. */
const pinsOf = ({ name, sprite, targets, pinless }: Threat) => ({ name, sprite, targets, pinless });

export default async function FactsPage() {
  const matchup = currentMatchup();
  const threats = await threatsOfBoth();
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
      <MoveDialogProvider>
        <Pins you={threats.you.map(pinsOf)} opponent={threats.opponent.map(pinsOf)} />
        <StabCoverageTables {...threats} />
      </MoveDialogProvider>
      <TypeCharts you={typeChartOf("you")} opponent={typeChartOf("opponent")} />
      <BaseStats you={statsOf("you")} opponent={statsOf("opponent")} />
    </div>
  );
}
