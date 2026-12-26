import { describe, expect, it } from "vitest";
import { getFormat, type Fighter } from "@/lib/format";
import type { DefenseBoost, PlayedSet, PokemonCondition } from "@/lib/season/types";
import { fakeFormat } from "@/test/fake-format";
import { flipsMatchup } from "./defense-boosts";
import { winner } from "./one-on-one";

// Seam: two Pokémon as they stand in, who wins the 1v1 out.
describe("a 1v1, with made-up damage", () => {
  type Made = {
    hit?: [number, number];
    speed?: number;
    heals?: number;
    quick?: number;
    hp?: number;
  };
  const fight = (a: Made, b: Made) => {
    const made: Record<string, Made> = { a, b };
    const format = fakeFormat({
      move: (name) => ({
        name,
        type: "Normal",
        description: "",
        traits: name === "quick" ? ["priority"] : [],
        attack:
          name === "heal"
            ? null
            : {
                type: "Normal",
                category: "Physical",
                power: 80,
                accuracy: 100,
                hits: [1, 1],
                attackStat: "atk",
                defenseStat: "def",
                dependable: true,
              },
        heals: name === "heal" ? 0.5 : undefined,
      }),
      damage: ({ species }, _target, name) => {
        const { hit = [0, 0], quick = 0 } = made[species] ?? {};
        return name === "quick" ? { low: quick, high: quick } : { low: hit[0], high: hit[1] };
      },
      speed: ({ species }) => made[species]?.speed ?? 100,
    });
    const contender = (species: "a" | "b") => ({
      fighter: { species, hp: made[species]?.hp, nature: "Hardy", evs: {} } satisfies Fighter,
      moves: [
        "hit",
        ...(made[species]?.heals ? ["heal"] : []),
        ...(made[species]?.quick ? ["quick"] : []),
      ],
    });
    return winner(format, contender("a"), contender("b"));
  };

  it("goes to whoever knocks the other out first", () => {
    expect(fight({ hit: [0.5, 0.5] }, { hit: [0.4, 0.4] })).toBe("a");
    expect(fight({ hit: [0.5, 0.5] }, { hit: [0.5, 0.5], speed: 101 })).toBe("b");
  });

  it("is a toss-up in a speed tie, or when it depends on the damage roll", () => {
    expect(fight({ hit: [0.5, 0.5] }, { hit: [0.5, 0.5] })).toBe("toss-up");
    expect(fight({ hit: [0.4, 0.5], speed: 101 }, { hit: [0.5, 0.5] })).toBe("toss-up");
  });

  it("counts the health each has left", () => {
    expect(fight({ hit: [0.5, 0.5] }, { hit: [0.5, 0.5], speed: 101, hp: 0.5 })).toBe("a");
    expect(fight({ hit: [0.5, 0.5], speed: 102, hp: 0.6 }, { hit: [0.5, 0.5], hp: 0.5 })).toBe("a");
  });

  it("goes to a Pokémon that heals more than it takes", () => {
    expect(fight({ hit: [0.1, 0.1], heals: 0.5 }, { hit: [0.45, 0.45] })).toBe("a");
    expect(fight({ hit: [0.1, 0.1], heals: 0.5 }, { hit: [0.6, 0.6] })).toBe("b");
    expect(fight({ hit: [0.1, 0.1], heals: 0.5 }, { hit: [0.2, 0.2], heals: 0.5 })).toBe("toss-up");
  });

  it("uses a priority move to finish", () => {
    const slow = { hit: [0.6, 0.6] as [number, number], quick: 0.4, speed: 50, hp: 0.9 };
    expect(fight(slow, { hit: [0.5, 0.5] })).toBe("a");
    expect(fight({ ...slow, quick: 0 }, { hit: [0.5, 0.5] })).toBe("b");
  });
});

describe("a move like Iron Defense", () => {
  const set = (species: string, moves: string[], more: Partial<PlayedSet> = {}): PlayedSet => ({
    species,
    ability: "Pressure",
    item: "Leftovers",
    moves,
    nature: "Impish",
    evs: { hp: 252, def: 252 },
    ivs: {},
    level: 100,
    tera_type: null,
    ...more,
  });
  const standing: PokemonCondition = {
    hp: 1,
    boosts: {},
    status: null,
    tera: null,
    item_gone: false,
  };
  const bird = set("Corviknight", ["Iron Defense", "Body Press", "Roost", "U-turn"]);
  const cat = set("Weavile", ["Knock Off", "Triple Axel"], {
    item: "Choice Band",
    nature: "Jolly",
    evs: { atk: 252, spe: 252 },
  });
  const special = set("Heatran", ["Magma Storm", "Earth Power"], {
    ability: "Flash Fire",
    nature: "Modest",
    evs: { spa: 252, spe: 252 },
  });
  const boost = (more: Partial<DefenseBoost>): DefenseBoost => ({
    battle_id: 1,
    slot_id: 1,
    species_id: "corviknight",
    turn: 1,
    move: "Iron Defense",
    user: standing,
    foe: standing,
    user_set: bird,
    foe_set: cat,
    ...more,
  });
  const format = getFormat();

  it("flips a 1v1 that its user was losing", () => {
    const hurt = { ...standing, hp: 0.45 };
    expect(flipsMatchup(format, boost({ user: hurt }))).toBe(true);
  });

  it("doesn't flip one that was already won, or that it can't win", () => {
    expect(flipsMatchup(format, boost({ foe: { ...standing, hp: 0.05 } }))).toBe(false);
    expect(flipsMatchup(format, boost({ foe_set: special }))).toBe(false);
  });

  it("counts only moves that raise nothing but defenses", () => {
    const user = { ...standing, hp: 0.45 };
    const curse = { ...bird, moves: [...bird.moves, "Bulk Up"] };
    expect(flipsMatchup(format, boost({ user, move: "Bulk Up", user_set: curse }))).toBe(false);
  });
});
