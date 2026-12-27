import { describe, expect, it } from "vitest";
import {
  alertText,
  canPostpone,
  coachNames,
  isOpen,
  outcome,
  signed,
  stillToPlay,
  weekToShow,
  yourPoolFirst,
  yoursFirst,
} from "./schedule";
import type { MatchResult, PoolStandings, ScheduledMatch, Season, Week } from "./types";

const week = (number: number, current = false) => ({ number, current }) as Week;
const match = (a: number, b: number, result: MatchResult | null = null): ScheduledMatch => ({
  id: a * 10 + b,
  slot_a_id: a,
  slot_b_id: b,
  plays_at: null,
  postponements: 0,
  result,
  battle_id: null,
  offer: null,
  may_forfeit: false,
});
const coach = (slot_id: number, coach_name: string | null) => ({
  slot_id,
  coach_name,
  label: `Slot ${slot_id}`,
});
const season = {
  my_slot_id: 1,
  my_pool_id: 20,
  pools: [
    { id: 10, order: [coach(3, "Misty"), coach(4, "Gary")] },
    { id: 20, order: [coach(1, "Ash"), coach(2, null), coach(5, "Brock")] },
  ],
} as Season;

describe("the week to show", () => {
  it("is the one we're in", () => {
    expect(weekToShow([week(1), week(2, true), week(3)])?.number).toBe(2);
  });
  it("is the first before the Season begins", () => {
    expect(weekToShow([week(1), week(2)])?.number).toBe(1);
    expect(weekToShow([])).toBeUndefined();
  });
});

describe("what an Admin is told", () => {
  const name = (slot: number) => (slot === 1 ? "Ash" : "Misty");
  it("names who didn't show up", () => {
    const alert = { match_id: 1, kind: "no-show" as const, slot_ids: [2] };
    expect(alertText(alert, name)).toMatch(/^Misty didn't log in/);
    expect(alertText({ ...alert, slot_ids: [1, 2] }, name)).toMatch(/^Ash and Misty didn't/);
  });
});

describe("order on the league page", () => {
  it("puts your own Match first, then your Pool's", () => {
    const ordered = yoursFirst(season, [match(3, 4), match(2, 5), match(4, 1)]);
    expect(ordered.map((m) => m.id)).toEqual([41, 25, 34]);
  });
  it("puts your own Pool's standings first", () => {
    const tables = [{ pool_id: 10 }, { pool_id: 20 }] as PoolStandings[];
    expect(yourPoolFirst(season, tables).map((t) => t.pool_id)).toEqual([20, 10]);
  });
});

describe("changing a Match", () => {
  it("is open in a hidden week only if it was postponed into it", () => {
    const hidden = { number: 2, hidden: true } as Week;
    expect(isOpen(hidden, match(1, 2))).toBe(false);
    expect(isOpen(hidden, { ...match(1, 2), postponements: 1 })).toBe(true);
    expect(isOpen({ ...hidden, hidden: false }, match(1, 2))).toBe(true);
  });
  it("can be postponed until the deadline, if there's a later week", () => {
    const due = (number: number) => ({ number, deadline: "2027-01-11T04:59:00Z" }) as Week;
    const weeks = [due(1), due(2)];
    expect(canPostpone(weeks, due(1), new Date("2027-01-11T04:58:00Z"))).toBe(true);
    expect(canPostpone(weeks, due(1), new Date("2027-01-11T04:59:00Z"))).toBe(false);
    expect(canPostpone(weeks, due(2), new Date("2027-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("how a Match went", () => {
  const names = coachNames(season);
  const name = (slot: number) => names.get(slot) ?? "?";

  it("names the winner first, whichever side they were on", () => {
    const won = { result: "battle", winner_slot_id: 4, margin: 3 } as const;
    expect(outcome(match(1, 4, won), name)).toBe("Gary beat Ash by 3");
  });
  it("says who forfeited", () => {
    const forfeit = { result: "forfeit", winner_slot_id: 1, margin: 3 } as const;
    expect(outcome(match(1, 2, forfeit), name)).toBe("Ash won, Slot 2 forfeited");
    const both = { result: "double-forfeit", winner_slot_id: null, margin: 3 } as const;
    expect(outcome(match(1, 2, both), name)).toBe("Ash and Slot 2 both forfeited");
  });
  it("says nothing until it's decided", () => {
    expect(outcome(match(1, 2), name)).toBeNull();
  });
});

it("shows a Differential with its sign", () => {
  expect([4, 0, -3].map(signed)).toEqual(["+4", "0", "−3"]);
});

describe("stillToPlay", () => {
  it("keeps the undecided matches, and the weeks that have one", () => {
    const won: MatchResult = { result: "battle", winner_slot_id: 1, margin: 2 };
    const weeks = [
      { ...week(1), matches: [match(1, 2, won)] },
      { ...week(2), matches: [match(1, 3, won), match(2, 4)] },
      { ...week(3), matches: [] },
    ];
    expect(stillToPlay(weeks)).toEqual([{ ...week(2), matches: [match(2, 4)] }]);
  });
});
