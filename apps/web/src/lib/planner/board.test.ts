import { describe, expect, it } from "vitest";
import type { DraftMon } from "@/lib/season/types";
import { boardRoster } from "./board";

// M2 Draft planner. What a board may hold is in lib/season/draft-rules.test.ts, and saving one in
// e2e/draft.spec.ts.
const mon = (name: string): DraftMon => ({
  id: name.toLowerCase(),
  name,
  sprite: name.toLowerCase(),
  types: ["Normal"],
  species: name,
  points: 1,
  teraPoints: 1,
  banned: false,
});

describe("a saved planner board", () => {
  it("keeps its order and Tera Captains, without Pokémon that left the format", () => {
    const board = { species: ["star", "gone", "a"], tera_captains: ["gone", "a"] };
    const { mons, captains } = boardRoster(board, [mon("A"), mon("Star")]);
    expect(mons.map((m) => m.name)).toEqual(["Star", "A"]);
    expect(captains).toEqual(["a"]);
  });

  it("starts empty", () => {
    expect(boardRoster(undefined, [mon("A")])).toEqual({ mons: [], captains: [] });
  });
});
