import { describe, expect, it } from "vitest";
import type { Team } from "./teams";
import { dayText, freeAgents, tradesLeft } from "./trades";
import type { DraftMon, Season, Trade } from "./types";

const mon = (id: string, points: number | null, banned = false): DraftMon => ({
  id,
  name: id,
  sprite: id,
  types: [],
  points,
  banned,
});
const team = (poolId: number, ...ids: string[]): Team => ({
  slotId: poolId,
  coach: "",
  poolId,
  poolName: "",
  pointsLeft: 0,
  picks: ids.map((speciesId) => ({ speciesId, points: 1 })),
  teraCaptains: [],
});

describe("Free Agents", () => {
  it("are on no Roster in the Pool, and the dearest comes first", () => {
    const mons = [
      mon("pikachu", 1),
      mon("garchomp", 19),
      mon("toxapex", 9),
      mon("koraidon", 20, true),
      mon("unown", null),
    ];
    const teams = [team(1, "toxapex"), team(2, "garchomp")];
    expect(freeAgents(mons, teams, 1).map((m) => m.id)).toEqual(["garchomp", "pikachu"]);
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
