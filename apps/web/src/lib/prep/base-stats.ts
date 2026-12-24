import type { StatId } from "@/lib/format";

type Stats = Readonly<Record<StatId, number>>;

export type StatSort = { stat: StatId; highestFirst: boolean };

/** Sorted by one base stat. Ties stay in Roster order. */
export function sortByStat<T extends { baseStats: Stats }>(
  pokemon: readonly T[],
  { stat, highestFirst }: StatSort,
): T[] {
  const sign = highestFirst ? -1 : 1;
  return pokemon.toSorted((a, b) => sign * (a.baseStats[stat] - b.baseStats[stat]));
}

/** The average of each stat, rounded. */
export function averageStats(all: readonly Stats[]): Record<StatId, number> {
  const average = (stat: StatId) =>
    Math.round(all.reduce((sum, stats) => sum + stats[stat], 0) / Math.max(all.length, 1));
  return {
    hp: average("hp"),
    atk: average("atk"),
    def: average("def"),
    spa: average("spa"),
    spd: average("spd"),
    spe: average("spe"),
  };
}

/** How good a base stat is, for coloring. The cutoffs are Draft Lab's. */
export function statLevel(value: number): "elite" | "high" | "mid" | "low" {
  if (value >= 120) return "elite";
  if (value >= 95) return "high";
  return value >= 70 ? "mid" : "low";
}
