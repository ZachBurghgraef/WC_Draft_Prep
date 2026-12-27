import { describe, expect, it } from "vitest";
import { typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { draftRules, type Roster } from "@/lib/season/draft-rules";
import type { DraftMon } from "@/lib/season/types";
import { boardWith, coverageChanges } from "./compare";
import { keyMoves } from "./key-moves";

// Comparing two Pokémon in the planner. The page itself is in e2e/draft.spec.ts.

const mon = (name: string, species: string, points: number, types: string[]): DraftMon => ({
  id: name.toLowerCase().replace("-", ""),
  name,
  sprite: name.toLowerCase(),
  types,
  species,
  points,
  teraPoints: points - 1,
  banned: false,
});
const wash = mon("Rotom-Wash", "479", 10, ["Electric", "Water"]);
const mow = mon("Rotom-Mow", "479", 4, ["Electric", "Grass"]);
const heatran = mon("Heatran", "485", 8, ["Fire", "Steel"]);
const cheap = mon("Sentret", "161", 1, ["Normal"]);
const rules = draftRules({ rosterSize: 3, pointBudget: 20, teraCaptains: 1, teraBudget: 15 }, [
  wash,
  mow,
  heatran,
  cheap,
]);
const board = (mons: DraftMon[], captains: string[] = []): Roster => ({ mons, captains });

describe("the board with each of two Pokémon", () => {
  it("swaps one for the other, wherever the board has it now", () => {
    const now = board([wash, heatran]);
    const [withWash, withMow] = [
      boardWith(rules, now, wash, mow),
      boardWith(rules, now, mow, wash),
    ];
    expect([withWash.pointsLeft, withMow.pointsLeft]).toEqual([2, 8]);
    expect([withWash.refused, withMow.refused]).toEqual([null, null]);
    expect(withMow.roster.mons.map((m) => m.name)).toEqual(["Heatran", "Rotom-Mow"]);
    expect(now.mons).toHaveLength(2); // nothing is added
  });

  it("adds each on its own when the board has neither", () => {
    expect(boardWith(rules, board([heatran]), mow, wash).pointsLeft).toBe(8);
  });

  it("keeps a planned Tera Captain at its captain price", () => {
    const now = board([wash], ["rotomwash"]);
    expect(boardWith(rules, now, wash, mow)).toMatchObject({ captain: true, pointsLeft: 11 });
    expect(boardWith(rules, now, mow, wash)).toMatchObject({ captain: false, pointsLeft: 16 });
  });

  it("says when the Draft wouldn't allow one of them", () => {
    const full = board([wash, heatran, cheap]);
    expect(boardWith(rules, full, mow, heatran).refused?.code).toBe("same-species");
  });
});

describe("what a swap does to the team's weaknesses", () => {
  const { types, chart } = typeChart(getFormat());

  it("lists only the attacking types that change, and says which way", () => {
    const changes = coverageChanges(chart, types, board([wash]), board([mow]));
    const byType = Object.fromEntries(changes.map((c) => [c.type, c]));
    expect(byType.Fire).toMatchObject({
      before: { weak: 0, resist: 1 },
      after: { weak: 1, resist: 0 },
      verdict: "worse",
    });
    expect(byType.Grass?.verdict).toBe("better");
    expect(byType.Normal).toBeUndefined();
    expect(coverageChanges(chart, types, board([wash]), board([wash]))).toEqual([]);
  });

  it("counts an immunity as better than a resistance", () => {
    const flyer = mon("Flyer", "2", 1, ["Flying"]);
    const bug = mon("Bug", "3", 1, ["Bug"]);
    const [ground] = coverageChanges(chart, ["Ground"], board([bug]), board([flyer]));
    expect(ground?.verdict).toBe("better");
  });

  it("calls a new weakness with a new resistance mixed", () => {
    const [fire] = coverageChanges(chart, ["Fire"], board([]), board([mow, wash]));
    expect(fire?.verdict).toBe("mixed");
  });
});

describe("the key moves two Pokémon get", () => {
  const format = getFormat();
  const species = (name: string) => format.species().find((s) => s.name === name)!;

  it("tells apart what one gets and what both get", async () => {
    const groups = await keyMoves(format, species("Rotom-Wash"), species("Rotom-Mow"));
    const group = (title: string) => groups.find((g) => g.title === title);
    const attacks = group("Strongest attack of each type");
    expect(attacks?.first).toEqual(["Hydro Pump"]);
    expect(attacks?.second).toEqual(["Leaf Storm"]);
    expect(group("Setup")?.both).toContain("Nasty Plot");
    expect(group("Pivoting")?.both).toContain("Volt Switch");
    expect(group("Status")?.both).toContain("Will-O-Wisp");
    expect(group("Recovery")).toBeUndefined();
  });

  it("counts a move as shared if both can learn it, even if only one would prefer it", async () => {
    const [attacks] = await keyMoves(format, species("Garchomp"), species("Hydreigon"));
    const { first, second, both } = attacks!;
    for (const name of [...first, ...second]) {
      const learns = await Promise.all([
        format.learns("Garchomp", name),
        format.learns("Hydreigon", name),
      ]);
      expect(learns, name).toEqual([first.includes(name), second.includes(name)]);
    }
    expect(both.length).toBeGreaterThan(0);
  });
});
