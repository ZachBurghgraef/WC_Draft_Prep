import { describe, expect, it } from "vitest";
import { captainPoints, whyNotCaptain } from "./captains";
import type { DraftCoach, DraftMon } from "./types";

// M2 live draft: choosing Tera Captains while drafting. The API's own check is in
// services/api/tests/league/test_draft_engine.py.
const mon = (name: string, points: number, teraPoints: number | null): DraftMon => ({
  id: name.toLowerCase(),
  name,
  sprite: name.toLowerCase(),
  types: ["Normal"],
  points,
  teraPoints,
  banned: false,
});
const star = mon("Star", 10, 14);
const mid = mon("Mid", 11, 11);
const big = mon("Big", 8, 12);
const never = mon("Never", 5, null);
const byId = new Map([star, mid, big, never].map((m) => [m.id, m]));
const limits = { tera_captains: 2, tera_budget: 25 };
const coach = (captains: string[], most = 50): DraftCoach => ({
  slot_id: 1,
  name: "Misty",
  points_left: most,
  most_for_next_pick: most,
  owed: 0,
  roster: [],
  current: [],
  tera_captains: captains,
});

describe("Tera Captains while drafting", () => {
  it("adds up captain prices, not normal ones", () => {
    expect(captainPoints(coach(["star", "mid"]), byId)).toBe(25);
  });

  it("allows one that fits every limit exactly", () => {
    expect(whyNotCaptain(mid, coach(["star"], 11), limits, byId)).toBeNull();
  });

  it("says why one doesn't fit", () => {
    expect(whyNotCaptain(never, coach([]), limits, byId)).toBe("Never can't be a Tera Captain");
    expect(whyNotCaptain(big, coach(["star"]), limits, byId)).toBe(
      "you have 11 captain points left",
    );
    expect(whyNotCaptain(big, coach(["star", "mid"]), limits, byId)).toBe(
      "you have all your Tera Captains",
    );
    expect(whyNotCaptain(big, coach([], 11), limits, byId)).toBe(
      "more than you can spend on this pick",
    );
  });
});
