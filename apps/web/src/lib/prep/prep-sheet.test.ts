import { describe, expect, it } from "vitest";
import { typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { fakeFormat } from "@/test/fake-format";
import { SUPPORT_MOVES, supportMoveGrid } from "./support-moves";
import { defensiveChart, typeGaps } from "./type-gaps";

// M5 Prep sheet. Seam: given both Rosters, the prep data the page shows. No Sets the opponent is
// likely to run or ran before (`.scratch/matchup-prep/spec.md`). Speeds are in `../speed.test.ts`.

describe("type gaps", () => {
  const { types, chart } = typeChart(fakeFormat());
  const rows = (...roster: string[][]) =>
    defensiveChart(
      roster.map((t, i) => ({ name: `P${i}`, types: t })),
      types,
      chart,
    );

  it("counts weak, and resist with immune, for each attacking type", () => {
    const [fire] = rows(["Grass"], ["Grass", "Water"], ["Water"]);
    expect(fire).toEqual({
      type: "Fire",
      multipliers: [2, 1, 0.5],
      weak: 1,
      resist: 1,
      gap: 0,
    });
    const normal = rows(["Ghost"]).find((row) => row.type === "Normal");
    expect(normal).toMatchObject({ weak: 0, resist: 1 });
  });

  it("puts the largest gap first and leaves out types nobody is weak to", () => {
    const { worst } = typeGaps(rows(["Grass"], ["Grass"], ["Fire"]));
    expect(worst.map((row) => [row.type, row.gap])).toEqual([
      ["Fire", 1],
      ["Water", -1],
    ]);
  });

  it("also shows a common weakness that the gap alone would hide", () => {
    const row = (type: string, weak: number, resist: number) => ({
      type,
      multipliers: [],
      weak,
      resist,
      gap: weak - resist,
    });
    const { worst } = typeGaps([row("A", 1, 0), row("B", 1, 0), row("C", 1, 0), row("D", 4, 4)]);
    expect(worst.map((r) => r.type)).toEqual(["A", "B", "C", "D"]);
  });

  it("names the types somebody is weak to and nobody resists", () => {
    expect(typeGaps(rows(["Grass"], ["Normal"])).unresisted).toEqual(["Fire"]);
  });
});

describe("support moves", () => {
  it("lists who learns each move on each Roster, grouped by job", async () => {
    const format = fakeFormat({
      learns: (name, move) => Promise.resolve(name === "Squirtle" && move === "Rapid Spin"),
    });
    const grid = await supportMoveGrid(format, { you: ["Charmander"], opponent: ["Squirtle"] });
    const removal = grid.find((group) => group.job === "Hazard removal");
    expect(removal?.moves).toMatchObject([{ name: "Rapid Spin", you: [], opponent: ["Squirtle"] }]);
    expect(removal?.unlearned).toContain("Defog");
  });

  it("leaves out moves the format doesn't have", async () => {
    const grid = await supportMoveGrid(fakeFormat({ move: () => undefined }), {
      you: [],
      opponent: [],
    });
    expect(grid.flatMap((group) => [...group.moves, ...group.unlearned])).toEqual([]);
  });

  it("names only moves Gen 9 has", () => {
    const missing = Object.values(SUPPORT_MOVES)
      .flat()
      .filter((name) => getFormat().move(name)?.name !== name);
    expect(missing).toEqual([]);
  });

  it("goes by Scarlet and Violet, not older games", async () => {
    const format = getFormat();
    expect(await format.learns("Corviknight", "Defog")).toBe(true);
    expect(await format.learns("Zapdos", "Defog")).toBe(false);
    // From its base form and from an earlier stage.
    expect(await format.learns("Rotom-Wash", "Will-O-Wisp")).toBe(true);
    expect(await format.learns("Rillaboom", "Fake Out")).toBe(true);
  });
});

describe("prep sheet (M5)", () => {
  it.todo("lists the opponent's current Roster");
  it.todo("prefills damage calcs from both Rosters via @smogon/calc");
});
