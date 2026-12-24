import { describe, expect, it } from "vitest";
import type { DraftMon } from "@/lib/season/types";
import { boardMons, pointsLeft, whyNot } from "./board";

// M2 Draft planner. Seam: the board model behind the planner. Saving is in e2e/draft.spec.ts.
const mon = (name: string, points: number | null, banned = false): DraftMon => ({
  id: name.toLowerCase(),
  name,
  sprite: name.toLowerCase(),
  types: ["Normal"],
  points,
  teraPoints: points,
  banned,
});
const rules = { rosterSize: 3, pointBudget: 20 };
const star = mon("Star", 15);

describe("draft planner board", () => {
  it("caps the board at the season's Roster size", () => {
    const board = [mon("A", 1), mon("B", 1), mon("C", 1)];
    expect(whyNot(board, mon("D", 1), rules)).toBe("This board is full");
    expect(whyNot(board, mon("D", 1), { ...rules, rosterSize: 4 })).toBeNull();
  });

  it("totals Point Values and shows the budget left", () => {
    expect(pointsLeft([], rules)).toBe(20);
    expect(pointsLeft([star, mon("A", 2)], rules)).toBe(3);
  });

  it("refuses a pick that would go over the Point Budget", () => {
    expect(whyNot([star], mon("A", 6), rules)).toBe("Over budget");
    expect(whyNot([star], mon("A", 5), rules)).toBeNull();
  });

  it("refuses a Pokémon the Tier List bans or doesn't price, and one already there", () => {
    expect(whyNot([], mon("A", 5, true), rules)).toBe("Banned");
    expect(whyNot([], mon("A", null), rules)).toBe("No point value");
    expect(whyNot([star], star, rules)).toBe("Already on this board");
  });

  it("works without points before there's a Season", () => {
    const none = { rosterSize: 3, pointBudget: null };
    expect(pointsLeft([star], none)).toBeNull();
    expect(whyNot([star], mon("A", null), none)).toBeNull();
  });

  it("reloads a saved board in its order, without Pokémon that left the format", () => {
    const mons = [mon("A", 1), star];
    expect(boardMons(["star", "gone", "a"], mons).map((m) => m.name)).toEqual(["Star", "A"]);
  });
});
