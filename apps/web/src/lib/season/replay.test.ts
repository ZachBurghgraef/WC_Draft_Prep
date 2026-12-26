import { describe, expect, it } from "vitest";
import { lastTurn, replayLines } from "./replay";
import type { SavedBattle } from "./types";

const LOG = [
  "|player|p1|p1|",
  "|player|p2|p2|",
  "|switch|p1a: p2|Garchomp, F|100/100",
  "|turn|1",
  "|-sidestart|p1: p1|move: Stealth Rock",
  "|-message|p2 forfeited.",
  "|turn|12",
  "|win|p1",
].join("\n");

const battle = (more: Partial<SavedBattle> = {}): SavedBattle => ({
  p1_slot_id: 7,
  p2_slot_id: 8,
  spectator_view: LOG,
  ...more,
});
const name = (slot: number) => (slot === 7 ? "Misty" : "Lt. Surge");

describe("a saved battle's replay", () => {
  it("puts the coaches' names back where the players' were", () => {
    expect(replayLines(battle(), name)).toEqual([
      "|player|p1|Misty|",
      "|player|p2|Lt. Surge|",
      "|switch|p1a: p2|Garchomp, F|100/100", // a Pokémon nicknamed "p2" keeps its name
      "|turn|1",
      "|-sidestart|p1: Misty|move: Stealth Rock",
      "|-message|Lt. Surge forfeited.",
      "|turn|12",
      "|win|Misty",
    ]);
  });

  it("can't be broken by a name with the log's own separators in it", () => {
    const [player] = replayLines(battle(), () => "Ash|\n$&");
    expect(player).toBe("|player|p1|Ash  $&|");
  });

  it("numbers the players when a slot is gone", () => {
    expect(replayLines(battle({ p1_slot_id: null }), name).at(-1)).toBe("|win|Player 1");
  });

  it("knows how many turns there were", () => {
    expect(lastTurn(LOG.split("\n"))).toBe(12);
    expect(lastTurn(["|player|p1|Misty|"])).toBe(0);
  });
});
