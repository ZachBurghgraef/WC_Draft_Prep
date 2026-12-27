import { Suspense } from "react";
import type { Metadata } from "next";
import { BOTH_SIDES, type Side } from "@/components/team-label";
import { parseBoost } from "@/lib/prep/boosts";
import { getFormat } from "@/lib/format";
import { loadMatchup, oneParam, type PrepMatchup } from "@/lib/prep/load";
import { matchupOf } from "@/lib/prep/matchup";
import { parseTeras } from "@/lib/prep/tera";
import { matchupThreats, type Threat } from "@/lib/prep/threats";
import { speedRow } from "@/lib/speed";
import { Card } from "../card";
import { MatchupBar } from "../matchup-bar";
import { BaseStats } from "./base-stats";
import { MoveDialogProvider } from "./move-dialog";
import { Pins, type Pinner } from "./pins";
import { SpeedTiers } from "./speed-tiers";
import { StabCoverageTables } from "./stab-coverage";
import { TeraMenus } from "./tera-menus";
import { TypeCharts } from "./type-charts";

export const metadata: Metadata = { title: "Matchup Facts" };

/** Only what the browser needs to show a Pokémon's Pins. */
const pinsOf = ({ name, sprite, tera, targets, pinless, boost }: Threat): Pinner => ({
  name,
  sprite,
  tera,
  targets,
  pinless,
  boost,
});

/** Pins and STAB coverage, with the Teras and the boost from the page's address. */
async function ThreatSections({
  matchup: { rosters, teras: options, key, teams },
  params,
}: {
  matchup: PrepMatchup;
  params: Awaited<PageProps<"/prep/facts">["searchParams"]>;
}) {
  const format = getFormat(rosters.formatId);
  const chosen = (side: Side) =>
    parseTeras(
      format,
      options[side].names.map((name) => ({ name })),
      params[side],
      options[side].rows,
    );
  const teras = { you: chosen("you"), opponent: chosen("opponent") };
  const stages = parseBoost(params.boost);
  const threats = await matchupThreats(rosters, { teras, stages });
  const menuOf = (side: Side) => ({
    rows: options[side].rows,
    captains: options[side].captains,
    choices: options[side].names.map((name) => ({ name, types: format.teraTypes(name) })),
  });
  return (
    <MoveDialogProvider matchup={key}>
      <TeraMenus
        menus={{ you: menuOf("you"), opponent: menuOf("opponent") }}
        teras={teras}
        vs={teams?.opponent?.slotId}
      >
        <Pins
          stages={stages}
          you={threats.you.map(pinsOf)}
          opponent={threats.opponent.map(pinsOf)}
        />
        <StabCoverageTables {...threats} />
      </TeraMenus>
    </MoveDialogProvider>
  );
}

export default async function FactsPage({ searchParams }: PageProps<"/prep/facts">) {
  const params = await searchParams;
  const loaded = await loadMatchup(oneParam(params.vs));
  const matchup = matchupOf(loaded.rosters);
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
    // What a Coach picked or assigned on this page belongs to one matchup, so another starts fresh.
    <div key={loaded.key} className="space-y-10">
      <MatchupBar matchup={loaded} />
      <Card
        title="How fast each Pokémon can be"
        intro="Where two bars overlap, either Pokémon could move first. Click one of yours at a speed to give it that speed. Assigned speeds reset when you leave this tab."
      >
        <SpeedTiers rows={speeds} />
      </Card>
      <Suspense fallback={<p className="text-sm text-muted">Working out the Pins…</p>}>
        <ThreatSections matchup={loaded} params={params} />
      </Suspense>
      <TypeCharts you={typeChartOf("you")} opponent={typeChartOf("opponent")} />
      <BaseStats you={statsOf("you")} opponent={statsOf("opponent")} />
    </div>
  );
}
