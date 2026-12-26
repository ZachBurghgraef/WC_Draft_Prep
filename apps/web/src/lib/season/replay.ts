import type { SavedBattle } from "./types";

/** A saved Battle's Spectator View, line by line, with the Coaches' names back in. The API saves it
 * with "p1" and "p2" in their place (services/api/src/wcd_api/battles/logs.py). */
export function replayLines(battle: SavedBattle, name: (slot: number) => string): string[] {
  const called = (slot: number | null, player: string) =>
    // "|" and a new line would end the name, or the log's line, early.
    (slot === null ? player : name(slot)).replace(/[|\r\n]/g, " ").trim() || player;
  const names: Record<string, string> = {
    p1: called(battle.p1_slot_id, "Player 1"),
    p2: called(battle.p2_slot_id, "Player 2"),
  };
  return battle.spectator_view
    .split("\n")
    .map((line) =>
      line.replace(
        /^(\|player\|p[12]\||\|win\||\|-?message\||\|-side[^|]*\|p[12]: )(p[12])(?=$|[| ])/,
        (_, before: string, player: string) => before + names[player],
      ),
    );
}

/** The number of the Battle's last turn. 0: it ended before the first. */
export function lastTurn(lines: readonly string[]): number {
  const last = lines.findLast((line) => line.startsWith("|turn|"));
  return last ? Number(last.split("|")[2]) : 0;
}
