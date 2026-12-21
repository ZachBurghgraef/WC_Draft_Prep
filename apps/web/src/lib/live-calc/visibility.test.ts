import { describe, it } from "vitest";

// M6 Spectating. Seam: the check that decides who receives the Live Calc for a Battle.
describe("Live Calc visibility (M6)", () => {
  it.todo("never sends the Live Calc to either participant while the Battle is live");
  it.todo("sends the Live Calc to a spectator while the Battle is live");
  it.todo("uses only what the Spectator View has revealed while the Battle is live");
  it.todo("shows the Live Calc to everyone in the replay once the Battle ends");
});
