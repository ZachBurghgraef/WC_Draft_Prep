import { describe, expect, it } from "vitest";
import { bestOffense, coachStats, evText, replayId, shown } from "./stats";
import type { BattlePokemon, PoolStandings, SeasonPokemon } from "./types";

const mon = (species_id: string, kos: number, faints: number, more: Partial<SeasonPokemon> = {}) =>
  ({ slot_id: 1, species_id, kos, indirect_kos: 0, faints, ...more }) as SeasonPokemon;

describe("the best offense", () => {
  it("ranks by KOs minus faints, indirect ones included, then by KOs", () => {
    const ranked = bestOffense([
      mon("pikachu", 1, 2),
      mon("toxapex", 0, 0, { indirect_kos: 3 }),
      mon("garchomp", 5, 2),
      mon("azelf", 1, 2),
    ]);
    expect(ranked.map((p) => p.species_id)).toEqual(["garchomp", "toxapex", "azelf", "pikachu"]);
  });
});

it("adds up each Coach's KOs and faints, across Pools", () => {
  const row = (slot_id: number, wins: number, differential: number) => ({
    slot_id,
    name: `Coach ${slot_id}`,
    wins,
    losses: 0,
    differential,
  });
  const tables = [{ rows: [row(1, 1, 2), row(2, 0, -2)] }, { rows: [row(3, 1, 5)] }];
  const stats = coachStats(tables as PoolStandings[], [
    mon("garchomp", 4, 1, { indirect_kos: 1 }),
    mon("toxapex", 1, 1),
    mon("pikachu", 2, 1, { slot_id: 2 }),
  ]);
  expect(stats.map((c) => [c.slotId, c.kos, c.faints])).toEqual([
    [3, 0, 0],
    [1, 6, 2],
    [2, 2, 1],
  ]);
});

it("writes EVs the usual way", () => {
  expect(evText({ spe: 252, hp: 0, atk: 252, def: 4 })).toBe("252 Atk / 4 Def / 252 Spe");
  expect(evText({})).toBe("");
});

it("lists what a replay showed", () => {
  const revealed = { "move: Knock Off": 2, "item: Leftovers": 3, "move: U-turn": 5 };
  expect(shown({ revealed } as unknown as BattlePokemon)).toEqual({
    moves: ["Knock Off", "U-turn"],
    item: "Leftovers",
  });
});

describe("a replay link", () => {
  it.each([
    ["https://replay.pokemonshowdown.com/gen9draft-123", "gen9draft-123"],
    ["replay.pokemonshowdown.com/gen9draft-123-abcpw?p2#turn3", "gen9draft-123-abcpw"],
    [" https://replay.pokemonshowdown.com/smogtours-gen9draft-9.json ", "smogtours-gen9draft-9"],
    ["gen9draft-123", "gen9draft-123"],
  ])("reads %s", (text, id) => expect(replayId(text)).toBe(id));
  it.each(["", "https://example.com/gen9draft-1", "my replay", "gen9draft"])("refuses %j", (text) =>
    expect(replayId(text)).toBeNull(),
  );
});
