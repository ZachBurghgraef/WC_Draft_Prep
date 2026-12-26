import { describe, expect, it } from "vitest";
import { asTimes, hoursIn, playableHours, weekToAnswer } from "./availability";
import type { ScheduledMatch, Week } from "./types";

const week = (number: number, matches: Partial<ScheduledMatch>[] = [], hidden = false) =>
  ({
    number,
    hidden,
    matches,
    deadline: `2027-01-0${number}T04:59:00Z`,
    ends_at: `2027-01-0${number}T09:00:00Z`,
  }) as Week;
const hour = (h: number) => `2027-01-01T0${h}:00:00.000Z`;

describe("the hours to choose from", () => {
  it("are whole ones after the deadline and before the week ends", () => {
    expect(playableHours(week(1))).toEqual([5, 6, 7, 8].map(hour));
  });
  it("are none when the deadline is at the week's end", () => {
    expect(playableHours({ ...week(1), ends_at: "2027-01-01T05:00:00Z" })).toEqual([]);
  });
});

describe("times and hours", () => {
  it("joins hours that touch", () => {
    expect(asTimes([hour(8), hour(5), hour(6)])).toEqual([
      { start: hour(5), end: hour(7) },
      { start: hour(8), end: hour(9) },
    ]);
  });
  it("finds the same hours again, however the API writes them", () => {
    const times = [{ start: "2027-01-01T05:00:00Z", end: "2027-01-01T07:00:00Z" }];
    expect(hoursIn(playableHours(week(1)), times)).toEqual([hour(5), hour(6)]);
    expect(hoursIn(playableHours(week(1)), [])).toEqual([]);
  });
});

describe("the week to answer for", () => {
  const me = { my_slot_id: 1 };
  const before = new Date("2026-12-31T00:00:00Z");
  const mine = { slot_a_id: 2, slot_b_id: 1, plays_at: null, result: null };
  it("is the first with a Match of yours that has no time", () => {
    const weeks = [
      week(1, [{ ...mine, slot_b_id: 3 }]),
      week(2, [{ ...mine, plays_at: "2027-01-02T08:00:00Z" }]),
      week(3, [mine]),
      week(4, [mine]),
    ];
    expect(weekToAnswer(me, weeks, before)?.number).toBe(3);
  });
  it("skips weeks whose deadline has passed", () => {
    const weeks = [week(1, [mine]), week(2, [mine])];
    expect(weekToAnswer(me, weeks, new Date("2027-01-01T05:00:00Z"))?.number).toBe(2);
  });
  it("is a secret week too, because you may be playing in it", () => {
    expect(weekToAnswer(me, [week(1, [], true)], before)?.number).toBe(1);
    expect(weekToAnswer(me, [week(1)], before)).toBeUndefined();
  });
});
