import { beforeAll, describe, expect, it } from "vitest";
import { findSpecies } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import {
  ANYTHING,
  fits,
  hasTypes,
  NO_SECOND_TYPE,
  typesBeside,
  type SearchFacts,
  type Wanted,
} from "./mon-search";
import { searchFacts } from "./search-facts";

describe("type combos", () => {
  it("match in either order", () => {
    expect(hasTypes(["Water", "Flying"], "Flying", "Water")).toBe(true);
    expect(hasTypes(["Water", "Flying"], "Water", "Ground")).toBe(false);
    expect(hasTypes(["Water", "Flying"], "Water", "")).toBe(true);
  });

  it("can ask for one type alone", () => {
    expect(hasTypes(["Water"], "Water", NO_SECOND_TYPE)).toBe(true);
    expect(hasTypes(["Water", "Flying"], "Water", NO_SECOND_TYPE)).toBe(false);
  });

  it("offer only second types that somebody has", () => {
    const mons = [["Water", "Flying"], ["Bug", "Water"], ["Fire"], ["Water"]];
    expect(
      typesBeside(
        mons.map((types) => ({ types })),
        "Water",
      ),
    ).toEqual(["Bug", "Flying"]);
  });
});

describe("searching by moves and stats", () => {
  const NAMES = ["Pelipper", "Corviknight", "Garchomp", "Toxapex"];
  const species = findSpecies(getFormat(), NAMES);
  let facts: SearchFacts;
  beforeAll(async () => {
    facts = await searchFacts(getFormat(), species, []);
  });
  const found = (wanted: Partial<Wanted>, from = facts) =>
    species.flatMap(({ id, name }) => {
      const why = fits(from.mons[id], { ...ANYTHING, ...wanted });
      return why ? [[name, ...why]] : [];
    });

  it("lets everyone through when nothing is asked for", () => {
    expect(found({})).toEqual(NAMES.map((name) => [name]));
    expect(found({ atLeast: { spe: undefined } })).toHaveLength(NAMES.length);
  });

  it("takes a stat that is exactly the lowest allowed, and shows it", () => {
    expect(found({ atLeast: { spe: 102 } })).toEqual([["Garchomp", "102 Spe"]]);
    expect(found({ atLeast: { spe: 103 } })).toEqual([]);
  });

  it("names the moves that do the job", () => {
    expect(found({ kinds: ["Any entry hazard"] })).toEqual([
      ["Garchomp", "Stealth Rock", "Spikes"],
      ["Toxapex", "Toxic Spikes"],
    ]);
  });

  it("needs every kind of move and every stat", () => {
    expect(
      found({ kinds: ["Any pivot move", "Reliable recovery"], atLeast: { def: 105 } }),
    ).toEqual([["Corviknight", "105 Def", "U-turn", "Roost"]]);
  });

  it("finds attacks by type, with the one that hits hardest from its own stats", () => {
    // Blizzard is stronger, but misses too often.
    expect(found({ kinds: ["Ice attack"] })).toContainEqual(["Pelipper", "Ice Beam"]);
    expect(found({ kinds: ["Dragon attack"] }).map(([name]) => name)).toContain("Garchomp");
  });

  it("doesn't count Tera Blast as a Normal attack", () => {
    expect(found({ kinds: ["Normal attack"] }).flat()).not.toContain("Tera Blast");
  });

  it("leaves out moves the League bans", async () => {
    const without = await searchFacts(getFormat(), species, ["Stealth Rock", "Toxic Spikes"]);
    expect(found({ kinds: ["Any entry hazard"] }, without)).toEqual([["Garchomp", "Spikes"]]);
    const kinds = without.groups.flatMap((group) => group.kinds.map(({ id }) => id));
    expect(kinds).not.toContain("Stealth Rock");
  });

  it("offers each kind of move once in the whole format", async () => {
    const all = getFormat()
      .species()
      .filter((s) => !s.isNonstandard && s.tier !== "Illegal");
    const { groups } = await searchFacts(getFormat(), all, []);
    const ids = groups.flatMap((group) => group.kinds.map(({ id }) => id));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("Fairy attack");
  });
});
