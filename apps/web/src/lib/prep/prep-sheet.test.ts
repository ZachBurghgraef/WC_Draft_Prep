import { describe, it } from "vitest";

// M5 Prep sheet. Seam: given both Rosters, the prep data the page shows. No Sets the opponent is
// likely to run or ran before (`.scratch/matchup-prep/spec.md`). Speeds are in `../speed.test.ts`.
describe("prep sheet (M5)", () => {
  it.todo("lists the opponent's current Roster");
  it.todo("ranks both Rosters together by base Speed");
  it.todo("finds each Roster's largest type gaps");
  it.todo("lists which Pokémon on each Roster learn each support move");
  it.todo("prefills damage calcs from both Rosters via @smogon/calc");
});
