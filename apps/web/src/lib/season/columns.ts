import type { DraftMon } from "./types";

export interface PointColumn {
  /** null: the Pokémon that can't be drafted. */
  points: number | null;
  mons: DraftMon[];
}

/** The Tier List as a draft board's columns: dearest first, each by name, and last the Pokémon that
 * are banned or have no Point Value. */
export function pointColumns(mons: readonly DraftMon[]): PointColumn[] {
  const byPoints = Map.groupBy(mons, (m) => (m.banned ? null : m.points));
  return [...byPoints]
    .map(([points, stack]) => ({
      points,
      mons: stack.toSorted((a, b) => a.name.localeCompare(b.name)),
    }))
    .sort((a, b) => (b.points ?? -1) - (a.points ?? -1));
}
