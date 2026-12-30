import { describe, expect, it } from "vitest";
import type { Team } from "./teams";
import { captainChanges, dayText, joiningNextWeek, takenIn, tradesLeft } from "./trades";
import type { DraftCoach, Season, SeasonSettings, Trade } from "./types";

const picksOf = (ids: string[]) => ids.map((speciesId) => ({ speciesId, points: 1 }));

const team = (poolId: number, ...ids: string[]): Team => ({
  slotId: poolId,
  coach: "",
  poolId,
  poolName: "",
  pointsLeft: 0,
  drafting: false,
  picks: picksOf(ids),
  teraCaptains: [],
  upcoming: { picks: picksOf(ids), teraCaptains: [] },
  problems: [],
});

describe("Pokémon taken in a Pool", () => {
  it("are the ones on its own Rosters", () => {
    expect([...takenIn([team(1, "toxapex"), team(2, "garchomp")], 1).keys()]).toEqual(["toxapex"]);
  });

  it("count a trade at once, even if it starts next week", () => {
    const late: Team = {
      ...team(1, "toxapex", "garchomp"),
      upcoming: { picks: picksOf(["pelipper", "garchomp"]), teraCaptains: [] },
    };
    expect([...takenIn([late], 1).keys()]).toEqual(["pelipper", "garchomp"]);
    expect(joiningNextWeek(late)).toEqual(["pelipper"]);
    expect(joiningNextWeek(team(1, "toxapex"))).toEqual([]);
  });
});

describe("Free Agent Trades left", () => {
  const season = { my_slot_id: 1, settings: { free_agent_trades: 2 } } as Season;
  const by = (slot_id: number): Trade => ({
    slot_id,
    coach_name: "",
    dropped: "a",
    added: "b",
    at: "",
  });

  it("count only the Coach's own", () => {
    expect(tradesLeft(season, { open: true, trades: [by(1), by(2), by(2)] })).toBe(1);
  });

  it("are none after the last day, or if the limit was lowered", () => {
    expect(tradesLeft(season, { open: false, trades: [] })).toBe(0);
    expect(tradesLeft(season, { open: true, trades: [by(1), by(1), by(1)] })).toBe(0);
  });
});

describe("Tera Captain changes", () => {
  const settings = { captain_changes: 2 } as SeasonSettings;
  const me = (made: number, free: number) =>
    ({
      tera_captains: ["old"],
      upcoming_captains: ["a", "b"],
      captain_changes_made: made,
      free_captains: free,
    }) as DraftCoach;

  it("cost one for each new captain", () => {
    expect(captainChanges(me(0, 0), settings, ["a", "c"])).toEqual({ cost: 1, left: 2 });
    expect(captainChanges(me(1, 0), settings, ["c", "d"])).toEqual({ cost: 2, left: 1 });
  });

  it("cost nothing for the same captains, one fewer, or a free place", () => {
    expect(captainChanges(me(0, 0), settings, ["b", "a"])?.cost).toBe(0);
    expect(captainChanges(me(0, 0), settings, ["a"])?.cost).toBe(0);
    expect(captainChanges(me(2, 1), settings, ["a", "c"])).toEqual({ cost: 0, left: 0 });
  });

  it("aren't limited by a server that doesn't count them", () => {
    expect(captainChanges({ tera_captains: [] } as unknown as DraftCoach, settings, [])).toBeNull();
  });
});

it("names a day without moving it to another time zone", () => {
  expect(dayText("2027-02-14")).toBe("February 14");
});
