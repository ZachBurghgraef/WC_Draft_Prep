import { describe, expect, it } from "vitest";
import { DEFAULT_FORMAT_ID, formatIds, getFormat } from "@/lib/format";

describe("getFormat", () => {
  it("defaults to Gen 9 6v6 singles, the only format that ships", () => {
    const format = getFormat();
    expect(format.id).toBe(DEFAULT_FORMAT_ID);
    expect(format).toMatchObject({ gen: 9, gameType: "singles", teamSize: 6 });
    expect(formatIds).toEqual([DEFAULT_FORMAT_ID]);
  });

  it("rejects an unknown format id", () => {
    expect(() => getFormat("gen1-doubles")).toThrow(/Unknown format/);
  });
});

describe("Gen 9 singles data (from Showdown)", () => {
  const format = getFormat();

  it("has the 18 battle types and leaves out Stellar", () => {
    const names = format.types().map((t) => t.name);
    expect(names).toHaveLength(18);
    expect(names).not.toContain("Stellar");
  });

  it("reads species from Showdown", () => {
    const garchomp = format.species().find((s) => s.id === "garchomp");
    expect(garchomp).toMatchObject({ name: "Garchomp", types: ["Dragon", "Ground"] });
  });
});
