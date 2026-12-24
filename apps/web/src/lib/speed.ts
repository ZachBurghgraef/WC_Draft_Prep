import type { GameFormat, StatId } from "@/lib/format";

/** A spread uses Speed EVs in fours, because fewer than four never add a point. */
const EV_STEP = 4;
const MAX_EVS = 252;
const RAISING_NATURE = "Timid";

export type SpeedNature = "neutral" | "raising";

/** One Pokémon on the speed chart (`components/speed-chart.tsx`), before any boost or item. */
export type SpeedRow = {
  name: string;
  side: "you" | "opponent";
  /** Its Speed at 0, 4, 8, … 252 EVs, with each kind of nature. */
  speeds: Readonly<Record<SpeedNature, readonly number[]>>;
  /** The Speed its Set gives it, if that is known. */
  current?: { speed: number; scarf: boolean };
};

/** Speeds at the chart's three levels: 0 EVs, 252 EVs, and 252 EVs with a Speed-raising nature. */
export type SpeedMarks = readonly [none: number, full: number, fullWithNature: number];

/** A way to reach a Speed. */
export type SpeedSpread = {
  evs: number;
  nature: SpeedNature;
  scarf: boolean;
  /** The Speed it gives, boost and Choice Scarf included. */
  speed: number;
};

type SpeedSet = {
  nature?: string;
  item?: string;
  evs: Readonly<Partial<Record<StatId, number>>>;
};

/** How fast a Pokémon can be and, given its Set, how fast it is. */
export function speedRow(
  format: GameFormat,
  side: SpeedRow["side"],
  name: string,
  set?: SpeedSet,
): SpeedRow {
  const species = format.species().find((s) => s.name === name);
  if (!species) throw new Error(`Unknown Pokémon ${name}`);
  const speed = (evs: number, nature?: string) =>
    format.calcStat("spe", species.baseStats.spe, evs, nature);
  const evs = Array.from({ length: MAX_EVS / EV_STEP + 1 }, (_, i) => i * EV_STEP);
  return {
    name: species.name,
    side,
    speeds: {
      neutral: evs.map((n) => speed(n)),
      raising: evs.map((n) => speed(n, RAISING_NATURE)),
    },
    ...(set && {
      current: {
        speed: speed(set.evs.spe ?? 0, set.nature),
        scarf: set.item === "Choice Scarf",
      },
    }),
  };
}

/** A Speed after a boost of 0 to 6 stages and, on top of that, a Choice Scarf. */
export function boostedSpeed(speed: number, boost: number, scarf: boolean): number {
  const boosted = Math.floor((speed * (2 + boost)) / 2);
  return scarf ? Math.floor(boosted * 1.5) : boosted;
}

/** The three levels at a boost. With a Choice Scarf and no boost, these are the +1 speeds. */
export function speedMarks({ speeds }: SpeedRow, boost = 0, scarf = false): SpeedMarks {
  const at = (speed = 0) => boostedSpeed(speed, boost, scarf);
  return [at(speeds.neutral[0]), at(speeds.neutral.at(-1)), at(speeds.raising.at(-1))];
}

/**
 * The cheapest spreads that reach a Speed at a boost: one without a Choice Scarf, one with it, or
 * both where the two ranges overlap. Empty if the Speed is outside both ranges.
 */
export function spreadsFor(row: SpeedRow, target: number, boost = 0): SpeedSpread[] {
  return [false, true].flatMap((scarf) => {
    const [slowest] = speedMarks(row, boost, scarf);
    if (target < slowest) return [];
    // A neutral nature first: a Speed-raising one costs another stat.
    for (const nature of ["neutral", "raising"] as const) {
      const speeds = row.speeds[nature].map((s) => boostedSpeed(s, boost, scarf));
      const step = speeds.findIndex((s) => s >= target);
      const speed = speeds[step];
      if (speed !== undefined) return [{ evs: step * EV_STEP, nature, scarf, speed }];
    }
    return [];
  });
}

/** The row with a spread as its Set, as after assigning a speed on the chart. */
export function withSpread(
  row: SpeedRow,
  { evs, nature, scarf }: Pick<SpeedSpread, "evs" | "nature" | "scarf">,
): SpeedRow {
  const speed = row.speeds[nature][evs / EV_STEP];
  if (speed === undefined) throw new Error(`No Speed at ${evs} EVs`);
  return { ...row, current: { speed, scarf } };
}
