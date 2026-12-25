import { Suspense } from "react";
import type { Metadata } from "next";
import { BOTH_SIDES, type Side } from "@/components/team-label";
import { parseBoost, type BoostStages } from "@/lib/prep/boosts";
import { currentMatchup } from "@/lib/prep/matchup";
import { parseTeras, type Tera } from "@/lib/prep/tera";
import { boostThreats, rosterThreats, teraEffect, type ShownThreat } from "@/lib/prep/threats";
import { speedRow } from "@/lib/speed";
import { Card } from "../card";
import { BaseStats } from "./base-stats";
import { MoveDialogProvider } from "./move-dialog";
import { Pins, type Pinner } from "./pins";
import { SpeedTiers } from "./speed-tiers";
import { StabCoverageTables } from "./stab-coverage";
import { TeraMenus } from "./tera-menus";
import { TypeCharts } from "./type-charts";

export const metadata: Metadata = { title: "Matchup Facts" };

const OTHER: Record<Side, Side> = { you: "opponent", opponent: "you" };

type Threats = Record<Side, readonly ShownThreat[]>;

/** Worked out once per build, because the Rosters are samples. */
async function threatsOfBoth(): Promise<Threats> {
  "use cache";
  const { format, you, opponent } = currentMatchup();
  const [yours, theirs] = await Promise.all([
    rosterThreats(format, you.species, opponent.species),
    rosterThreats(format, opponent.species, you.species),
  ]);
  return { you: yours, opponent: theirs };
}

/** The threats once a Pokémon has Terastallized, and what that changed. */
async function threatsWithTera(
  before: Threats,
  teras: Record<Side, readonly Tera[]>,
): Promise<Threats> {
  if (teras.you.length + teras.opponent.length === 0) return before;
  const matchup = currentMatchup();
  const threatsOf = async (side: Side) => {
    const threats = await rosterThreats(
      matchup.format,
      matchup[side].species,
      matchup[OTHER[side]].species,
      { roster: teras[side], targets: teras[OTHER[side]] },
      before[side],
    );
    return threats.map((threat, i) => {
      const old = before[side][i];
      return old ? { ...threat, effect: teraEffect(old, threat) } : threat;
    });
  };
  const [yours, theirs] = await Promise.all([threatsOf("you"), threatsOf("opponent")]);
  return { you: yours, opponent: theirs };
}

/** The threats once every Pokémon that can has boosted. Kept, so switching back is quick. */
async function threatsWithBoost(
  unboosted: Threats,
  teras: Record<Side, readonly Tera[]>,
  stages: BoostStages | null,
): Promise<Threats> {
  "use cache";
  if (!stages) return unboosted;
  const matchup = currentMatchup();
  const threatsOf = (side: Side) =>
    boostThreats(
      matchup.format,
      matchup[side].species,
      matchup[OTHER[side]].species,
      { roster: teras[side], targets: teras[OTHER[side]] },
      stages,
      unboosted[side],
    );
  const [yours, theirs] = await Promise.all([threatsOf("you"), threatsOf("opponent")]);
  return { you: yours, opponent: theirs };
}

/** Only what the browser needs to show a Pokémon's Pins. */
const pinsOf = ({ name, sprite, tera, targets, pinless, effect, boost }: ShownThreat): Pinner => ({
  name,
  sprite,
  tera,
  targets,
  pinless,
  effect,
  boost,
});

/** Pins and STAB coverage, with the Teras and the boost from the page's address. */
async function ThreatSections({
  before,
  searchParams,
}: { before: Threats } & Pick<PageProps<"/prep/facts">, "searchParams">) {
  const params = await searchParams;
  const { format, you, opponent } = currentMatchup();
  const teras = {
    you: parseTeras(format, you.species, params.you),
    opponent: parseTeras(format, opponent.species, params.opponent),
  };
  const stages = parseBoost(params.boost);
  const threats = await threatsWithBoost(await threatsWithTera(before, teras), teras, stages);
  const choicesOf = (side: Side) =>
    (side === "you" ? you : opponent).species.map(({ name }) => ({
      name,
      types: format.teraTypes(name),
    }));
  return (
    <MoveDialogProvider>
      <TeraMenus choices={{ you: choicesOf("you"), opponent: choicesOf("opponent") }} teras={teras}>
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
  const before = await threatsOfBoth();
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
      <Suspense fallback={<p className="text-sm text-muted">Working out the Pins…</p>}>
        <ThreatSections before={before} searchParams={searchParams} />
      </Suspense>
      <TypeCharts you={typeChartOf("you")} opponent={typeChartOf("opponent")} />
      <BaseStats you={statsOf("you")} opponent={statsOf("opponent")} />
    </div>
  );
}
