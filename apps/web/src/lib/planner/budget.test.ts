import { describe, it } from "vitest";

// M2 Draft planner. Seam: the board model behind the planner (picks in, totals out).
describe("draft planner board (M2)", () => {
  it.todo("caps the board at the league's Roster size, not a hard-coded number");
  it.todo("totals Point Values and shows the budget left");
  it.todo("refuses a pick that would go over the Point Budget");
  it.todo("refuses a species the Tier List bans");
  it.todo("saves and reloads a board");
});
