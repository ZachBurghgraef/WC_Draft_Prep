import { describe, expect, it } from "vitest";
import { listDraftableSpecies, typeChart } from "@/lib/dex";
import { fakeFormat, fakeSpecies } from "@/test/fake-format";

describe("listDraftableSpecies", () => {
  it("leaves out non-standard and illegal species and sorts by name", () => {
    const names = listDraftableSpecies(fakeFormat()).map((s) => s.name);
    expect(names).toEqual(["Charmander", "Charmeleon", "Squirtle"]);
  });

  it("totals base stats", () => {
    const format = fakeFormat({
      species: () => [
        fakeSpecies({
          name: "Statmon",
          baseStats: { hp: 1, atk: 2, def: 3, spa: 4, spd: 5, spe: 6 },
        }),
      ],
    });
    expect(listDraftableSpecies(format)[0]?.bst).toBe(21);
  });
});

describe("typeChart", () => {
  it("fills every pair, defaulting to neutral", () => {
    const { types, chart } = typeChart(fakeFormat());
    expect(types).toEqual(["Fire", "Grass", "Water", "Normal", "Ghost"]);
    expect(chart.Fire?.Grass).toBe(2);
    expect(chart.Fire?.Normal).toBe(1);
    expect(chart.Normal?.Ghost).toBe(0);
  });
});
