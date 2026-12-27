import type { Side } from "@/components/team-label";
import type { Boosts, FormatSpecies, GameFormat } from "@/lib/format";
import { dependableAttacks, type AttackMove } from "./attacks";
import { setups, type BoostStages, type Setup } from "./boosts";
import { matchupOf, type Rosters } from "./matchup";
import { boostedPins, findPins, type Pin } from "./pins";
import { stabCoverage, type StabCoverage } from "./stab-coverage";
import { teraOf, type Tera } from "./tera";

type NamedMove = { name: string; type: string };

/**
 * Why a move has become a Pin: Terastallizing made it one, the boost did, or the boost brought back
 * one that Terastallizing had taken away.
 */
export type PinNews = "tera" | "boost" | "back";

export type ShownPin = Pin & { news: PinNews | null };

export type ThreatTarget = {
  name: string;
  sprite: string;
  tera?: string;
  pins: ShownPin[];
  /** The moves Terastallizing stopped from being a Pin, unless the boost brings them back. */
  lost: NamedMove[];
};

/** What one Pokémon threatens the other Roster with. */
export type Threat = {
  name: string;
  sprite: string;
  /** The type it has Terastallized into. */
  tera?: string;
  /** One for each target, in Roster order. */
  targets: ThreatTarget[];
  /** Attacks that aren't a Pin on anyone, in name order. */
  pinless: NamedMove[];
  coverage: StabCoverage;
  /** The coverage counts before anyone Terastallized. */
  before: { neutral: number; superEffective: number };
  /** The boost, if there is one: the moves it can boost with, and how many Pins that adds. */
  boost: { stages: BoostStages; setups: Setup[]; gained: number } | null;
};

export type Threats = Record<Side, readonly Threat[]>;

/** What has happened before the attack. */
export type Situation = {
  teras?: Partial<Record<Side, readonly Tera[]>>;
  stages?: BoostStages | null;
};

/**
 * What each Roster can do to the other, from the moves and abilities its Pokémon could have. Any
 * Teras come first, then the boost, and each threat says what the two of them changed.
 */
export async function matchupThreats(
  rosters: Rosters,
  { teras = {}, stages = null }: Situation = {},
): Promise<Threats> {
  "use cache";
  const { format, you, opponent } = matchupOf(rosters);
  const plain = await plainThreats(rosters);
  const threatsOf = async (
    before: readonly BareThreat[],
    roster: readonly FormatSpecies[],
    targets: readonly FormatSpecies[],
    sideTeras: SideTeras,
  ) => {
    const changed = (sideTeras.roster?.length ?? 0) + (sideTeras.targets?.length ?? 0) > 0;
    const unboosted = changed
      ? await bareThreats(format, roster, targets, sideTeras, before)
      : before;
    return Promise.all(
      roster.map(async (species, i) => {
        const [old, now] = [before[i], unboosted[i]];
        if (!old || !now) throw new Error(`No threats for ${species.name}`);
        const boosted = stages && (await boost(format, species, now, targets, stages));
        return compare(old, now, boosted);
      }),
    );
  };
  const [yours, theirs] = await Promise.all([
    threatsOf(plain.you, you.species, opponent.species, {
      roster: teras.you,
      targets: teras.opponent,
    }),
    threatsOf(plain.opponent, opponent.species, you.species, {
      roster: teras.opponent,
      targets: teras.you,
    }),
  ]);
  return { you: yours, opponent: theirs };
}

type SideTeras = { roster?: readonly Tera[]; targets?: readonly Tera[] };

/** A threat at one step, before it is compared with the others. */
type BareThreat = {
  name: string;
  sprite: string;
  tera?: string;
  attacks: readonly AttackMove[];
  targets: { name: string; sprite: string; tera?: string; pins: readonly Pin[] }[];
  coverage: StabCoverage;
};

/** Kept for each pair of Rosters, because it only changes when one of them does. */
async function plainThreats(rosters: Rosters): Promise<Record<Side, BareThreat[]>> {
  "use cache";
  const { format, you, opponent } = matchupOf(rosters);
  const [yours, theirs] = await Promise.all([
    bareThreats(format, you.species, opponent.species),
    bareThreats(format, opponent.species, you.species),
  ]);
  return { you: yours, opponent: theirs };
}

/** Passing what it was `before` anyone Terastallized saves working out Pins that stay the same. */
function bareThreats(
  format: GameFormat,
  roster: readonly FormatSpecies[],
  targets: readonly FormatSpecies[],
  teras: SideTeras = {},
  before: readonly BareThreat[] = [],
): Promise<BareThreat[]> {
  return Promise.all(
    roster.map(async (species, i) => {
      const tera = teraOf(teras.roster, species.name);
      const attacks = await dependableAttacks(format, species, tera);
      return {
        name: species.name,
        sprite: species.sprite,
        tera,
        attacks,
        targets: targets.map((target, j) => {
          const targetTera = teraOf(teras.targets, target.name);
          const same = tera || targetTera ? undefined : before[i]?.targets[j]?.pins;
          const pins =
            same ??
            findPins(format, species, attacks, target, { attacker: tera, target: targetTera });
          return { name: target.name, sprite: target.sprite, tera: targetTera, pins };
        }),
        coverage: stabCoverage(format, species, attacks, targets, {
          attacker: tera,
          team: teras.targets,
        }),
      };
    }),
  );
}

type Boosted = { stages: BoostStages; setups: Setup[]; pins: Pin[][] };

/**
 * A Pokémon's Pins on each target once it has boosted. Only the stats it has a move to raise go up.
 * STAB coverage stays the same, because it doesn't depend on stats.
 */
async function boost(
  format: GameFormat,
  species: FormatSpecies,
  { tera, attacks, targets: unboosted }: BareThreat,
  targets: readonly FormatSpecies[],
  stages: BoostStages,
): Promise<Boosted> {
  const ways = await setups(format, species, attacks, tera);
  const boosts: Boosts = Object.fromEntries(
    ways.filter(({ moves }) => moves.length > 0).map(({ stat }) => [stat, stages]),
  );
  const pins = targets.map((target, j) => {
    const now = unboosted[j];
    const types = { attacker: tera, target: now?.tera };
    return boostedPins(format, species, attacks, target, types, boosts, now?.pins ?? []);
  });
  return { stages, setups: ways, pins };
}

/** One threat to show, from what it was plain, after any Teras, and after any boost. */
function compare(plain: BareThreat, unboosted: BareThreat, boosted: Boosted | null): Threat {
  const { name, sprite, tera, attacks, coverage } = unboosted;
  const has = (pins: readonly Pin[] | undefined, move: string) =>
    pins?.some((pin) => pin.move === move) ?? false;
  const targets = unboosted.targets.map((target, j) => {
    const before = plain.targets[j]?.pins ?? [];
    const pins = boosted?.pins[j] ?? target.pins;
    const newsOf = (move: string): PinNews | null => {
      if (has(target.pins, move)) return has(before, move) ? null : "tera";
      return has(before, move) ? "back" : "boost";
    };
    return {
      ...target,
      pins: pins.map((pin) => ({ ...pin, news: newsOf(pin.move) })),
      lost: before
        .filter(({ move }) => !has(target.pins, move) && !has(pins, move))
        .map(({ move, type }) => ({ name: move, type })),
    };
  });
  const all = targets.flatMap(({ pins }) => pins);
  return {
    name,
    sprite,
    tera,
    targets,
    pinless: attacks
      .filter((move) => !has(all, move.name))
      .map((move) => ({ name: move.name, type: move.attack.type }))
      .toSorted((a, b) => a.name.localeCompare(b.name)),
    coverage,
    before: { neutral: plain.coverage.neutral, superEffective: plain.coverage.superEffective },
    boost: boosted && {
      stages: boosted.stages,
      setups: boosted.setups,
      gained: all.filter(({ news }) => news === "boost" || news === "back").length,
    },
  };
}
