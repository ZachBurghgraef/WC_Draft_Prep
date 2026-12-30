import { describe, expect, it } from "vitest";
import {
  bestDefense,
  bestOffense,
  bestSupport,
  coachStats,
  evText,
  mostKosFirst,
  replayId,
  shown,
  whatItDid,
} from "./stats";
import type { BattlePokemon, PoolStandings, SeasonPokemon } from "./types";

const mon = (species_id: string, kos: number, faints: number, more: Partial<SeasonPokemon> = {}) =>
  ({
    slot_id: 1,
    species_id,
    kos,
    indirect_kos: 0,
    faints,
    saved_by_item: 0,
    ...more,
  }) as SeasonPokemon;

describe("what a Pokémon did in a battle", () => {
  const did = (more: object) => ({
    kos: 0,
    indirect_kos: 0,
    fainted: false,
    damage_dealt: 0,
    damage_taken: 0,
    switches_in: 1,
    ...more,
  });

  it("says it in a line", () => {
    expect(
      whatItDid(
        did({ kos: 1, indirect_kos: 1, damage_dealt: 180, damage_taken: 100, fainted: true }),
      ),
    ).toBe("2 KOs (1 indirect) · dealt 180% · took 100% · fainted");
    expect(whatItDid(did({ kos: 1 }))).toBe("1 KO · dealt 0% · took 0%");
    expect(whatItDid(did({ switches_in: 0 }))).toBe("never came in");
  });

  it("puts the most KOs first, then the most damage", () => {
    const [a, b, c] = [
      did({ damage_dealt: 90 }),
      did({ damage_dealt: 200 }),
      did({ indirect_kos: 1 }),
    ];
    expect(mostKosFirst([a, b, c])).toEqual([c, b, a]);
  });
});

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

describe("the best defense", () => {
  it("ranks by average place, and leaves out Pokémon with none of it", () => {
    const pokemon = [
      mon("pikachu", 9, 0, { absorbed: 0, healed: 0 }),
      mon("dodrio", 0, 1, { absorbed: 70, healed: 0 }),
      mon("corviknight", 0, 1, { absorbed: 60, healed: 50 }),
      mon("alomomola", 0, 1, { absorbed: 20, healed: 130 }),
    ];
    const flips = [
      { slot_id: 1, species_id: "corviknight" },
      { slot_id: 2, species_id: "dodrio" }, // another Coach's
    ];
    const ranked = bestDefense(pokemon, flips);
    expect(ranked.map((p) => [p.species_id, p.flipped, p.averagePlace.toFixed(1)])).toEqual([
      ["corviknight", 1, "1.7"], // 2, 2, 1
      ["alomomola", 0, "2.0"], // 3, 1, 2
      ["dodrio", 0, "2.0"], // 1, 3, 2
    ]);
  });

  it("counts a hit survived only because of an item for half", () => {
    const ranked = bestDefense(
      [
        mon("dodrio", 0, 1, { absorbed: 99, healed: 0, saved_by_item: 99 }),
        mon("corviknight", 0, 1, { absorbed: 60, healed: 0 }),
        mon("smeargle", 0, 1, { absorbed: 70, healed: 0, saved_by_item: 40 }), // 30 on its own
      ],
      [],
    );
    expect(ranked.map((p) => [p.species_id, p.absorbed])).toEqual([
      ["corviknight", 60],
      ["dodrio", 50],
      ["smeargle", 50],
    ]);
  });

  it("counts hits in full from an API that doesn't send item saves yet", () => {
    const older = mon("dodrio", 0, 1, { absorbed: 99, healed: 0 });
    delete (older as Partial<SeasonPokemon>).saved_by_item;
    expect(bestDefense([older], [])[0]?.absorbed).toBe(99);
  });
});

describe("the best support", () => {
  const support = (id: string, statuses: number, burn: number, rocks: number, turns: number) =>
    mon(id, 0, 0, {
      statuses,
      status_damage: burn,
      hazard_damage: rocks,
      turns_lost: turns,
    });

  it("ranks by average place over every number, where level Pokémon share a place", () => {
    const ranked = bestSupport([
      support("tinglu", 0, 0, 90, 0), // 3, 3, 1, 2
      support("toxapex", 4, 80, 0, 0), // 1, 1, 3, 2
      support("clefable", 2, 10, 30, 3), // 2, 2, 2, 1
      support("garchomp", 0, 0, 0, 0),
    ]);
    expect(ranked.map((p) => [p.species_id, p.averagePlace])).toEqual([
      ["clefable", 1.75],
      ["toxapex", 1.75],
      ["tinglu", 2.25],
    ]);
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
