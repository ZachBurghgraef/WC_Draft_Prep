import { teamCoverage, type TypeChart, type TypeCounts } from "@/lib/coverage";
import type { DraftRules, Refusal, Roster } from "@/lib/season/draft-rules";
import type { DraftMon } from "@/lib/season/types";

/** A board with one of the two compared Pokémon on it, and not the other. */
export interface Option {
  roster: Roster;
  /** Why the Draft wouldn't allow it there. */
  refused: Refusal | null;
  /** It costs its captain price here. */
  captain: boolean;
  pointsLeft: number | null;
}

/** The board with this Pokémon and without `other`, whichever of them is on it now. */
export function boardWith(
  rules: DraftRules,
  board: Roster,
  mon: DraftMon,
  other: DraftMon,
): Option {
  const kept = rules.dropping(rules.dropping(board, mon.id), other.id);
  const planned = board.captains.includes(mon.id);
  const ways = rules.waysToPick(kept, mon);
  const captain = planned || ways.captainOnly;
  const roster = {
    mons: [...kept.mons, mon],
    captains: captain ? [...kept.captains, mon.id] : kept.captains,
  };
  return {
    roster,
    refused: planned ? rules.whyNotPick(kept, mon, true) : ways.refused,
    captain,
    pointsLeft: rules.tally(roster).pointsLeft,
  };
}

/** The attacking types that the two boards take differently. */
export function coverageChanges(
  chart: TypeChart,
  types: readonly string[],
  [first, second]: readonly [Roster, Roster],
): { type: string; first: TypeCounts; second: TypeCounts }[] {
  const after = teamCoverage(chart, types, second.mons);
  return teamCoverage(chart, types, first.mons).flatMap((a, i) => {
    const b = after[i]!;
    const same = a.weak === b.weak && a.resist === b.resist && a.immune === b.immune;
    return same ? [] : [{ type: a.type, first: a, second: b }];
  });
}
