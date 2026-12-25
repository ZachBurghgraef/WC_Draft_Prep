import type { DraftMon } from "@/lib/season/types";

// The board behind the draft planner: Pokémon in, totals and refusals out.

export interface BoardRules {
  rosterSize: number;
  /** null before there's a Season: nothing has a Point Value yet. */
  pointBudget: number | null;
}

export function pointsLeft(board: readonly DraftMon[], rules: BoardRules): number | null {
  if (rules.pointBudget === null) return null;
  return rules.pointBudget - board.reduce((sum, m) => sum + (m.points ?? 0), 0);
}

/** Why this Pokémon can't go on the board, or null if it can. */
export function whyNot(
  board: readonly DraftMon[],
  mon: DraftMon,
  rules: BoardRules,
): string | null {
  if (board.some((m) => m.id === mon.id)) return "Already on this board";
  if (board.length >= rules.rosterSize) return "This board is full";
  if (rules.pointBudget === null) return null;
  if (mon.banned) return "Banned";
  if (mon.points === null) return "No point value";
  if (mon.points > (pointsLeft(board, rules) ?? 0)) return "Over budget";
  return null;
}

/** The saved board's Pokémon, in order. One that left the format is dropped. */
export function boardMons(species: readonly string[], mons: readonly DraftMon[]): DraftMon[] {
  const byId = new Map(mons.map((m) => [m.id, m]));
  return species.flatMap((id) => byId.get(id) ?? []);
}
