import { describe, expect, it } from "vitest";
import {
  draftOf,
  fromRoundRobin,
  NEW_MATCH,
  oddities,
  scheduleBody,
  withAnotherWeek,
  type DraftWeek,
} from "./schedule-draft";
import type { Week } from "./types";

const week = (startsOn: string, ...pairs: [number, number][]): DraftWeek => ({
  kind: "regular",
  startsOn,
  matches: pairs.map(([a, b]) => ({ ...NEW_MATCH, a, b })),
});
const catchUp = (startsOn: string): DraftWeek => ({ kind: "catch-up", startsOn, matches: [] });

describe("starting from a round robin", () => {
  it("puts the weeks seven days apart, with a Catch-up Week at the end", () => {
    const rounds = [[{ slot_a_id: 1, slot_b_id: 2 }], [{ slot_a_id: 1, slot_b_id: 3 }]];
    expect(fromRoundRobin(rounds, "2027-02-22")).toEqual([
      week("2027-02-22", [1, 2]),
      week("2027-03-01", [1, 3]),
      catchUp("2027-03-08"),
    ]);
  });
});

describe("another week", () => {
  it("goes a week after the last one, or on the day the Admin chose", () => {
    expect(withAnotherWeek([], "2027-01-04")).toEqual([week("2027-01-04")]);
    expect(withAnotherWeek([week("2027-01-04")], "")).toEqual([
      week("2027-01-04"),
      week("2027-01-11"),
    ]);
  });
  it("goes before the Catch-up Week", () => {
    expect(withAnotherWeek([week("2027-01-04"), catchUp("2027-01-11")], "")).toEqual([
      week("2027-01-04"),
      week("2027-01-11"),
      catchUp("2027-01-18"),
    ]);
  });
});

describe("saving", () => {
  it("names the Matches that were there already", () => {
    const saved = {
      kind: "regular",
      starts_on: "2027-01-04",
      matches: [{ id: 7, slot_a_id: 1, slot_b_id: 2, result: null }],
    } as unknown as Week;
    expect(scheduleBody([...draftOf([saved]), week("2027-01-11", [2, 1])])).toEqual({
      weeks: [
        {
          kind: "regular",
          starts_on: "2027-01-04",
          matches: [{ match_id: 7, slot_a_id: 1, slot_b_id: 2 }],
        },
        {
          kind: "regular",
          starts_on: "2027-01-11",
          matches: [{ match_id: null, slot_a_id: 2, slot_b_id: 1 }],
        },
      ],
    });
  });
  it("waits for a day and for both Coaches", () => {
    expect(scheduleBody([week("")])).toBe("Week 1 needs a first day.");
    const half = { ...week("2027-01-04"), matches: [{ ...NEW_MATCH, a: 1 }] };
    expect(scheduleBody([half])).toBe("Choose both coaches for every match in week 1.");
  });
});

describe("what may be a mistake", () => {
  const coaches = new Map([
    [1, "Ash"],
    [2, "Gary"],
    [3, "Misty"],
  ]);
  it("points out who plays twice, who sits out, and rematches", () => {
    const weeks = [week("2027-01-04", [1, 2], [1, 3]), week("2027-01-11", [2, 1])];
    expect(oddities(weeks, coaches)).toEqual([
      ["More than one match: Ash."],
      ["Gary and Ash play in week 1 too.", "No match: Misty."],
    ]);
  });
  it("says nothing about an empty Catch-up Week", () => {
    expect(oddities([catchUp("2027-01-04")], coaches)).toEqual([[]]);
  });
});
