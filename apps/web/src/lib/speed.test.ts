import { describe, expect, it } from "vitest";
import { getFormat } from "@/lib/format";
import { fakeFormat } from "@/test/fake-format";
import { speedRow } from "./speed";

const evs = (spe: number) => ({ hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe });

describe("speedRow", () => {
  it("gives the three levels, the same at +1, and the Set's own Speed", () => {
    // The fake format's Squirtle has base Speed 50.
    expect(speedRow(fakeFormat(), "you", { species: "Squirtle", evs: evs(100) })).toEqual({
      name: "Squirtle",
      side: "you",
      normal: [100, 163, 179],
      boosted: [150, 244, 268],
      current: 125,
    });
  });

  it("matches the speeds Gen 9 Showdown gives", () => {
    const row = speedRow(getFormat(), "opponent", {
      species: "Zapdos",
      nature: "Modest",
      evs: evs(252),
    });
    expect(row).toMatchObject({ normal: [236, 299, 328], boosted: [354, 448, 492], current: 299 });
  });

  it("rejects a Pokémon the format doesn't have", () => {
    expect(() => speedRow(fakeFormat(), "you", { species: "Nope", evs: evs(0) })).toThrow(/Nope/);
  });
});
