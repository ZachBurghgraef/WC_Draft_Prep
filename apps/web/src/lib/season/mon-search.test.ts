import { beforeAll, describe, expect, it } from "vitest";
import { findSpecies } from "@/lib/dex";
import { getFormat, type StatId } from "@/lib/format";
import {
  fits,
  newFilter,
  ONE_TYPE,
  type Filter,
  type SearchFacts,
  type StatRule,
} from "./mon-search";
import { searchFacts } from "./search-facts";

const types = (every: boolean, ...chosen: string[]): Filter => ({ kind: "types", chosen, every });
const moves = (...chosen: string[]): Filter => ({ kind: "moves", group: "", chosen, every: false });
const abilities = (...chosen: string[]): Filter => ({ kind: "abilities", chosen, every: false });
const stats = (...rules: [StatId, StatRule["comparison"], number][]): Filter => ({
  kind: "stats",
  rules: rules.map(([stat, comparison, value]) => ({ stat, comparison, value })),
});

describe("type combos", () => {
  const passes = (own: string[], filter: Filter) =>
    fits({ types: own, affordable: true, facts: undefined }, [filter]) !== null;

  it("need both types, in either order", () => {
    expect(passes(["Water", "Flying"], types(true, "Flying", "Water"))).toBe(true);
    expect(passes(["Water", "Flying"], types(true, "Water", "Ground"))).toBe(false);
  });

  it("can take any of the types instead", () => {
    expect(passes(["Water", "Flying"], types(false, "Water", "Ground"))).toBe(true);
    expect(passes(["Fire"], types(false, "Water", "Ground"))).toBe(false);
  });

  it("can ask for one type alone", () => {
    expect(passes(["Water"], types(true, "Water", ONE_TYPE))).toBe(true);
    expect(passes(["Water", "Flying"], types(true, "Water", ONE_TYPE))).toBe(false);
  });
});

describe("searching by moves and stats", () => {
  const NAMES = ["Pelipper", "Corviknight", "Garchomp", "Toxapex"];
  const species = findSpecies(getFormat(), NAMES);
  let facts: SearchFacts;
  beforeAll(async () => {
    facts = await searchFacts(getFormat(), species, []);
  });
  const found = (filters: Filter[], from = facts) =>
    species.flatMap(({ id, name, types }) => {
      const why = fits({ types, affordable: name !== "Garchomp", facts: from.mons[id] }, filters);
      return why ? [[name, ...why]] : [];
    });

  it("lets everyone through until something is chosen", () => {
    const blocks = [
      newFilter("types"),
      newFilter("moves", "Pivoting"),
      newFilter("stats"),
      newFilter("abilities"),
    ];
    expect(found([])).toHaveLength(NAMES.length);
    expect(found(blocks)).toEqual(NAMES.map((name) => [name]));
  });

  it("can leave out what costs too much", () => {
    expect(found([newFilter("affordable")]).flat()).not.toContain("Garchomp");
  });

  it("compares a base stat with a number, and shows it", () => {
    expect(found([stats(["spe", "greater than", 101])])).toEqual([["Garchomp", "102 Spe"]]);
    expect(found([stats(["spe", "greater than", 102])])).toEqual([]);
    expect(found([stats(["spe", "at least", 102])])).toEqual([["Garchomp", "102 Spe"]]);
    expect(found([stats(["spe", "at most", 35])])).toEqual([["Toxapex", "35 Spe"]]);
    expect(found([stats(["spe", "less than", 35])])).toEqual([]);
  });

  it("can hold one stat between two numbers", () => {
    const between = stats(["spe", "greater than", 60], ["spe", "less than", 102]);
    expect(found([between])).toEqual([
      ["Pelipper", "65 Spe"],
      ["Corviknight", "67 Spe"],
    ]);
  });

  it("finds any of the chosen abilities, hidden ones too", () => {
    expect(found([abilities("Drizzle", "Regenerator")])).toEqual([
      ["Pelipper", "Drizzle"],
      ["Toxapex", "Regenerator"],
    ]);
  });

  it("names the moves that do the job", () => {
    expect(found([moves("Any entry hazard")])).toEqual([
      ["Garchomp", "Stealth Rock", "Spikes"],
      ["Toxapex", "Toxic Spikes"],
    ]);
  });

  it("needs every block", () => {
    expect(
      found([moves("Any pivot move"), moves("Reliable recovery"), stats(["def", "at least", 105])]),
    ).toEqual([["Corviknight", "U-turn", "Roost", "105 Def"]]);
  });

  it("needs one move of a block, or all of them", () => {
    const recovery = moves("Reliable recovery", "Any entry hazard");
    expect(found([recovery]).map(([name]) => name)).toEqual(NAMES);
    expect(found([{ ...recovery, every: true } as Filter]).map(([name]) => name)).toEqual([
      "Toxapex",
    ]);
  });

  it("finds attacks by type, with the one that hits hardest from its own stats", () => {
    // Blizzard is stronger, but misses too often.
    expect(found([moves("Ice attack")])).toContainEqual(["Pelipper", "Ice Beam"]);
    expect(found([moves("Dragon attack")]).map(([name]) => name)).toContain("Garchomp");
  });

  it("doesn't count Tera Blast as a Normal attack", () => {
    expect(found([moves("Normal attack")]).flat()).not.toContain("Tera Blast");
  });

  it("leaves out moves and abilities the League bans", async () => {
    const without = await searchFacts(getFormat(), species, [
      "Stealth Rock",
      "Toxic Spikes",
      "Drizzle",
    ]);
    expect(found([abilities("Drizzle")], without)).toEqual([]);
    expect(found([moves("Any entry hazard")], without)).toEqual([["Garchomp", "Spikes"]]);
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
