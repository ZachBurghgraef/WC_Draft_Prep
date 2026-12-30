import { describe, expect, it } from "vitest";
import { draftedTeams, opponentsOf, teamsSoFar } from "./teams";
import type { DraftCoach, DraftRoom, DraftStatus } from "./types";

const coach = (
  slot: number,
  species: string[],
  captains: string[] = [],
  current = species.map((species_id) => ({ species_id, points: 10 })),
): DraftCoach => ({
  slot_id: slot,
  name: `Coach ${slot}`,
  points_left: 5,
  most_for_next_pick: 0,
  owed: 0,
  roster: species.map((species_id, i) => ({
    species_id,
    points: 10,
    round: i + 1,
    catch_up: false,
  })),
  current,
  tera_captains: captains,
});

const room = (pool: number, status: DraftStatus, coaches: DraftCoach[]): DraftRoom => ({
  pool_id: pool,
  pool_name: `Pool ${pool}`,
  draft_at: null,
  status,
  version: 1,
  seconds_left: null,
  pause_reason: null,
  can_finish: false,
  turn: null,
  up_next: [],
  coaches,
  last_was_skip: false,
  my_slot_id: 1,
  am_admin: false,
});

describe("drafted Rosters", () => {
  it("come only from Pools that have finished drafting", () => {
    const teams = draftedTeams([
      room(1, "done", [coach(1, ["garchomp", "clefable"], ["clefable"])]),
      room(2, "live", [coach(2, ["heatran"])]),
      room(3, "waiting", [coach(3, [])]),
    ]);
    expect(teams).toHaveLength(1);
    expect(teams[0]).toMatchObject({
      slotId: 1,
      picks: [{ speciesId: "garchomp" }, { speciesId: "clefable" }],
      teraCaptains: ["clefable"],
    });
  });

  it("can be seen while the Draft is still going", () => {
    const teams = teamsSoFar([
      room(1, "done", [coach(1, ["garchomp"])]),
      room(2, "live", [coach(2, ["heatran"]), coach(3, [])]),
      room(3, "paused", [coach(4, ["clefable"])]),
    ]);
    expect(teams.map((team) => [team.slotId, team.drafting])).toEqual([
      [1, false],
      [2, true],
      [4, true],
    ]);
  });

  it("are what a Coach has after their Free Agent Trades", () => {
    const traded = [
      { species_id: "heatran", points: 12 },
      { species_id: "clefable", points: 10 },
    ];
    const [team] = draftedTeams([
      room(1, "done", [coach(1, ["garchomp", "clefable"], ["clefable"], traded)]),
    ]);
    expect(team).toMatchObject({
      pointsLeft: 5,
      picks: [{ speciesId: "heatran", points: 12 }, { speciesId: "clefable" }],
      teraCaptains: ["clefable"],
    });
  });

  it("keep a trade that starts next week apart from this week's Roster", () => {
    const late = {
      ...coach(1, ["garchomp", "clefable"], ["clefable"]),
      upcoming: [
        { species_id: "garchomp", points: 10 },
        { species_id: "heatran", points: 12 },
      ],
      upcoming_captains: ["heatran"],
    };
    const [team] = draftedTeams([room(1, "done", [late])]);
    expect(team).toMatchObject({
      picks: [{ speciesId: "garchomp" }, { speciesId: "clefable" }],
      teraCaptains: ["clefable"],
      upcoming: {
        picks: [{ speciesId: "garchomp" }, { speciesId: "heatran" }],
        teraCaptains: ["heatran"],
      },
    });
  });

  it("leave out a Coach who never picked anyone", () => {
    expect(draftedTeams([room(1, "done", [coach(1, []), coach(2, ["heatran"])])])).toHaveLength(1);
  });

  it("list opponents from the Coach's own Pool first, and never the Coach", () => {
    const teams = draftedTeams([
      room(1, "done", [coach(1, ["a"]), coach(2, ["b"])]),
      room(2, "done", [coach(3, ["a"]), coach(4, ["b"])]),
    ]);
    const mine = teams.find((team) => team.slotId === 3);
    if (!mine) throw new Error("no team");
    expect(opponentsOf(teams, mine).map((team) => team.slotId)).toEqual([4, 1, 2]);
  });
});
