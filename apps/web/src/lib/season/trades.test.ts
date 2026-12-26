import { describe, expect, it } from "vitest";
import type { Team } from "./teams";
import { dayText, refund, takenIn, tradesLeft } from "./trades";
import type { DraftMon, Season, Trade } from "./types";

const team = (poolId: number, ...ids: string[]): Team => ({
  slotId: poolId,
  coach: "",
  poolId,
  poolName: "",
  pointsLeft: 0,
  drafting: false,
  picks: ids.map((speciesId) => ({ speciesId, points: 1 })),
  teraCaptains: [],
  problems: [],
});

describe("Pokémon taken in a Pool", () => {
  it("are the ones on its own Rosters", () => {
    expect([...takenIn([team(1, "toxapex"), team(2, "garchomp")], 1).keys()]).toEqual(["toxapex"]);
  });
});

describe("dropping a Pokémon", () => {
  const kingambit: DraftMon = {
    id: "kingambit",
    name: "Kingambit",
    sprite: "kingambit",
    types: [],
    points: 10,
    teraPoints: 14,
    banned: false,
  };

  it("gives back its captain price if it was a Tera Captain", () => {
    expect(refund(kingambit, [])).toBe(10);
    expect(refund(kingambit, ["kingambit"])).toBe(14);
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

it("names a day without moving it to another time zone", () => {
  expect(dayText("2027-02-14")).toBe("February 14");
});
