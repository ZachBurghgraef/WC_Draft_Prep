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

/** "mixed": more weaknesses and as many more resistances, or the other way around. */
export type Verdict = "better" | "worse" | "mixed" | "same";

export type CoverageChange = {
  type: string;
  before: TypeCounts;
  after: TypeCounts;
  verdict: Exclude<Verdict, "same">;
};

/** Being immune counts for more than resisting. */
const safety = ({ weak, resist, immune }: TypeCounts) => resist + 2 * immune - weak;

/** Whether a team takes one attacking type better or worse than before. */
export function verdictOf(a: TypeCounts, b: TypeCounts): Verdict {
  if (a.weak === b.weak && a.resist === b.resist && a.immune === b.immune) return "same";
  const change = safety(b) - safety(a);
  return change > 0 ? "better" : change < 0 ? "worse" : "mixed";
}

/** The attacking types that a team takes differently after a swap. */
export function coverageChanges(
  chart: TypeChart,
  types: readonly string[],
  before: Roster,
  after: Roster,
): CoverageChange[] {
  const now = teamCoverage(chart, types, after.mons);
  return teamCoverage(chart, types, before.mons).flatMap((a, i) => {
    const b = now[i] ?? a; // both lists have every type, in the same order
    const verdict = verdictOf(a, b);
    return verdict === "same" ? [] : [{ type: a.type, before: a, after: b, verdict }];
  });
}
