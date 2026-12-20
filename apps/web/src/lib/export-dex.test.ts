import { describe, expect, it } from "vitest";
import { buildDexExport } from "@/lib/export-dex";
import { fakeFormat } from "@/test/fake-format";

describe("buildDexExport", () => {
  const data = buildDexExport(fakeFormat());

  it("records which format the data came from", () => {
    expect(data.gen).toBe(0);
    expect(data.format).toEqual({
      id: "fake",
      name: "[Fake] Test Format",
      gameType: "singles",
      teamSize: 6,
    });
  });

  it("drops non-standard species but keeps illegal ones for the graph", () => {
    expect(data.species.map((s) => s.name)).toEqual([
      "Squirtle",
      "Charmander",
      "Charmeleon",
      "Glitchmon",
    ]);
  });

  it("keeps the fields the knowledge graph builder reads", () => {
    const charmander = data.species.find((s) => s.id === "charmander");
    expect(Object.keys(charmander!).sort()).toEqual(
      ["abilities", "baseStats", "evos", "id", "name", "num", "prevo", "tier", "types"].sort(),
    );
    expect(data.types[0]).toEqual({
      id: "fire",
      name: "Fire",
      effectiveness: { Fire: 0.5, Grass: 2, Water: 0.5 },
    });
  });
});
