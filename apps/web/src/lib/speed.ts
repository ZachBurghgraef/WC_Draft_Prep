import type { GameFormat, StatId } from "@/lib/format";

/** Speeds at the chart's three levels: 0 EVs, 252 EVs, and 252 EVs with a Speed-raising nature. */
export type SpeedMarks = readonly [none: number, full: number, fullWithNature: number];

/** One Pokémon on the speed chart (`components/speed-chart.tsx`). */
export type SpeedRow = {
  name: string;
  side: "you" | "opponent";
  normal: SpeedMarks;
  /** The same levels at +1 Speed, which is also what a Choice Scarf gives. */
  boosted: SpeedMarks;
  /** The Speed its Set has, if that is known. */
  current?: number;
};

type SpeedSet = { species: string; nature?: string; evs: Readonly<Record<StatId, number>> };

const MAX_EVS = 252;
const SPEED_NATURE = "Timid";

const boost = (speed: number) => Math.floor(speed * 1.5);

/** How fast a Pokémon can be, and how fast this Set makes it. */
export function speedRow(format: GameFormat, side: SpeedRow["side"], set: SpeedSet): SpeedRow {
  const species = format.species().find((s) => s.name === set.species);
  if (!species) throw new Error(`Unknown Pokémon ${set.species}`);
  const speed = (evs: number, nature?: string) =>
    format.calcStat("spe", species.baseStats.spe, evs, nature);
  const normal: SpeedMarks = [speed(0), speed(MAX_EVS), speed(MAX_EVS, SPEED_NATURE)];
  return {
    name: species.name,
    side,
    normal,
    boosted: [boost(normal[0]), boost(normal[1]), boost(normal[2])],
    current: speed(set.evs.spe, set.nature),
  };
}
