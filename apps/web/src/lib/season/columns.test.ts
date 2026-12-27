import { describe, expect, it } from "vitest";
import { pointColumns } from "./columns";
import type { DraftMon } from "./types";

// M2 draft board. Seam: the columns behind the board in the draft room and planner.
const mon = (name: string, points: number | null, banned = false): DraftMon => ({
  id: name.toLowerCase(),
  name,
  sprite: name.toLowerCase(),
  types: ["Normal"],
  species: name,
  points,
  teraPoints: points,
  banned,
});
const shown = (mons: DraftMon[]) =>
  pointColumns(mons).map((c) => [c.points, ...c.mons.map((m) => m.name)]);

describe("draft board columns", () => {
  it("makes a column for each Point Value in use, dearest first, each by name", () => {
    expect(shown([mon("B", 1), mon("Star", 19), mon("A", 1), mon("Free", 0)])).toEqual([
      [19, "Star"],
      [1, "A", "B"],
      [0, "Free"],
    ]);
  });

  it("puts banned Pokémon and ones without points in a last column", () => {
    expect(shown([mon("Unpriced", null), mon("Banned", 20, true), mon("A", 1)])).toEqual([
      [1, "A"],
      [null, "Banned", "Unpriced"],
    ]);
  });
});
