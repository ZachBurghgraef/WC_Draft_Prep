import { describe, expect, it } from "vitest";
import { parseSets, withMove, withoutMove } from "./week-sets";

const full = { Weavile: ["Knock Off", "Ice Shard", "Low Kick", "Swords Dance"] };

describe("the week's Sets", () => {
  it("adds a move once, without touching other Pokémon", () => {
    const once = withMove({ Heatran: ["Magma Storm"] }, "Weavile", "Knock Off");
    expect(once).toEqual({ Heatran: ["Magma Storm"], Weavile: ["Knock Off"] });
    expect(withMove(once, "Weavile", "Knock Off")).toEqual(once);
  });

  it("only changes a full Set by replacing one of its moves", () => {
    expect(withMove(full, "Weavile", "Icicle Crash")).toEqual(full);
    expect(withMove(full, "Weavile", "Icicle Crash", "Low Kick").Weavile).toEqual([
      "Knock Off",
      "Ice Shard",
      "Icicle Crash",
      "Swords Dance",
    ]);
  });

  it("removes a move", () => {
    expect(withoutMove(full, "Weavile", "Ice Shard").Weavile).not.toContain("Ice Shard");
  });

  it("starts empty when what was saved is damaged", () => {
    expect(parseSets(null)).toEqual({});
    expect(parseSets("{oops")).toEqual({});
    expect(parseSets('["a"]')).toEqual({});
    expect(parseSets('{"Weavile":["Knock Off",3],"Heatran":"x"}')).toEqual({
      Weavile: ["Knock Off"],
    });
  });
});
