import { describe, expect, it } from "vitest";
import { getFormat, type GameFormat } from "@/lib/format";
import { fakeFormat, fakeSpecies } from "@/test/fake-format";
import { averageStats, sortByStat, statLevel } from "./base-stats";
import { currentMatchup } from "./matchup";
import { HAZARDS, JOBS, REMOVAL, STATUS, supportRows, type Tool } from "./support-moves";
import { defensiveChart, typeGaps } from "./type-gaps";

// M5 Prep sheet. Seam: given both Rosters, the prep data the page shows. No Sets the opponent is
// likely to run or ran before (`.scratch/matchup-prep/spec.md`). Speeds are in `../speed.test.ts`.

const species = (format: GameFormat, name: string) => {
  const found = format.species().find((s) => s.name === name);
  if (!found) throw new Error(`no ${name}`);
  return found;
};

describe("type charts and gaps", () => {
  const rows = (...roster: string[][]) =>
    defensiveChart(
      fakeFormat(),
      roster.map((types) => ({ types, abilities: [] })),
    );
  const inGen9 = (name: string, type: string) => {
    const format = getFormat();
    const row = defensiveChart(format, [species(format, name)]).find((r) => r.type === type);
    return row?.cells[0];
  };

  it("counts weak, resist and immune apart for each attacking type", () => {
    const fire = rows(["Grass"], ["Grass", "Water"], ["Water"]).find((r) => r.type === "Fire");
    expect(fire).toMatchObject({ weak: 1, resist: 1, immune: 0, gap: 0 });
    expect(fire?.cells.map((c) => c.multiplier)).toEqual([2, 1, 0.5]);
    const normal = rows(["Ghost"]).find((row) => row.type === "Normal");
    expect(normal).toMatchObject({ weak: 0, resist: 0, immune: 1, gap: -1 });
  });

  it("lists the types in the games' order", () => {
    const types = defensiveChart(getFormat(), []).map((row) => row.type);
    expect(types.slice(0, 3)).toEqual(["Normal", "Fire", "Water"]);
    expect(types.at(-1)).toBe("Fairy");
    expect(types).toHaveLength(18);
  });

  it("counts the best ability a Pokémon could have, and names it", () => {
    expect(inGen9("Rotom-Wash", "Ground")).toEqual({ multiplier: 0, ability: "Levitate" });
    expect(inGen9("Heatran", "Fire")).toEqual({ multiplier: 0, ability: "Flash Fire" });
    expect(inGen9("Azumarill", "Ice")).toEqual({ multiplier: 0.25, ability: "Thick Fat" });
    expect(inGen9("Rhyperior", "Water")).toEqual({ multiplier: 3, ability: "Solid Rock" });
    // An ability that changes nothing isn't named: Corviknight is immune by type.
    expect(inGen9("Corviknight", "Ground")).toEqual({ multiplier: 0, ability: null });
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
      cells: [],
      weak,
      resist,
      immune: 0,
      gap: weak - resist,
    });
    const { worst } = typeGaps([row("A", 1, 0), row("B", 1, 0), row("C", 1, 0), row("D", 4, 4)]);
    expect(worst.map((r) => r.type)).toEqual(["A", "B", "C", "D"]);
  });

  it("names the types somebody is weak to and nobody resists or is immune to", () => {
    expect(typeGaps(rows(["Grass"], ["Normal"])).unresisted).toEqual(["Fire"]);
    expect(typeGaps(rows(["Ghost"], ["Normal"])).unresisted).toEqual([]);
  });
});

describe("support moves", () => {
  const one = async (format: GameFormat, tool: Tool, you: string[], opponent: string[] = []) => {
    const rosters = {
      you: you.map((name) => species(format, name)),
      opponent: opponent.map((name) => species(format, name)),
    };
    const [row] = await supportRows(format, rosters, [tool]);
    if (!row) throw new Error("no row");
    return row;
  };
  const allTools = [
    ...HAZARDS,
    ...REMOVAL,
    ...[...STATUS, ...JOBS].flatMap((group) => group.tools),
  ];

  it("lists who can do a job on each Roster, and with which moves", async () => {
    const format = fakeFormat({
      learns: (name, move) => Promise.resolve(name === "Squirtle" && move !== "Nasty Plot"),
    });
    const tool = { moves: ["Swords Dance", "Nasty Plot"], also: ["Tail Glow"] };
    const row = await one(format, tool, ["Charmander"], ["Squirtle"]);
    expect(row.label).toBe("Swords Dance / Nasty Plot");
    expect(row.about).toContain("Tail Glow: Uses Tail Glow.");
    expect(row.you).toEqual([]);
    expect(row.opponent).toEqual([
      { name: "Squirtle", sprite: "squirtle", using: ["Swords Dance", "Tail Glow"] },
    ]);
  });

  it("counts abilities, and Poison types that can stand on the ground", async () => {
    const mon = (name: string, types: string[], abilities: string[]) =>
      fakeSpecies({ name, types, abilities });
    const roster = [
      mon("Muk", ["Poison"], ["Stench"]),
      mon("Crobat", ["Poison", "Flying"], ["Inner Focus"]),
      mon("Weezing", ["Poison"], ["Levitate", "Neutralizing Gas"]),
      mon("Koffing", ["Poison"], ["Levitate"]),
      mon("Hatterene", ["Psychic"], ["Magic Bounce"]),
    ];
    const format = fakeFormat({ species: () => roster });
    const names = roster.map((p) => p.name);
    const grounded = await one(format, { grounded: "Poison" }, names);
    expect(grounded.you.map((p) => p.name)).toEqual(["Muk", "Weezing"]);
    const bounce = await one(format, { abilities: ["Magic Bounce"] }, names);
    expect(bounce.you).toMatchObject([{ name: "Hatterene", using: ["Magic Bounce"] }]);
  });

  it("names only moves and abilities Gen 9 has", () => {
    const format = getFormat();
    const names = allTools.flatMap((tool) => [...(tool.moves ?? []), ...(tool.also ?? [])]);
    expect(names.filter((name) => format.move(name)?.name !== name)).toEqual([]);
    const known = new Set(format.species().flatMap((s) => s.abilities));
    const abilities = allTools.flatMap((tool) => tool.abilities ?? []);
    expect(abilities.filter((ability) => !known.has(ability))).toEqual([]);
  });

  it("gives every row a name and an explanation", async () => {
    const rows = await supportRows(getFormat(), { you: [], opponent: [] }, allTools);
    expect(rows.filter((row) => !row.label || !row.about)).toEqual([]);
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

describe("move traits (from Showdown)", () => {
  const traits = (name: string) => getFormat().move(name)?.traits;

  it("sorts moves by what they do", () => {
    expect(traits("Ice Shard")).toEqual(["priority"]);
    expect(traits("Protect")).toEqual([]);
    expect(traits("Flame Charge")).toEqual(["boosting"]);
    expect(traits("Charge Beam")).toEqual(["boosting"]);
    // Only a 10% chance.
    expect(traits("Ancient Power")).toEqual([]);
    expect(traits("Snarl")).toEqual(["weakening"]);
    expect(traits("Icy Wind")).toEqual(["slowing"]);
    expect(traits("Scary Face")).toEqual(["slowing"]);
    // Lowers its user's Speed, not the target's.
    expect(traits("Curse")).toEqual([]);
    expect(traits("Hammer Arm")).toEqual([]);
  });
});

describe("base stats", () => {
  it("sorts either way and keeps the Roster's order for ties", () => {
    const { species: roster } = currentMatchup().you;
    const fastest = sortByStat(roster, { stat: "spe", highestFirst: true });
    expect(fastest[0]?.name).toBe("Weavile");
    expect(sortByStat(roster, { stat: "spe", highestFirst: false })[0]?.name).toBe("Amoonguss");
  });

  it("averages a Roster and rounds", () => {
    const stats = (n: number) => ({ hp: n, atk: n, def: n, spa: n, spd: n, spe: n });
    expect(averageStats([stats(50), stats(101)])).toEqual(stats(76));
    expect(averageStats([])).toEqual(stats(0));
  });

  it("levels a stat", () => {
    expect([120, 119, 95, 94, 70, 69].map(statLevel)).toEqual([
      "elite",
      "high",
      "high",
      "mid",
      "mid",
      "low",
    ]);
  });
});

describe("prep sheet (M5)", () => {
  it.todo("lists the opponent's current Roster");
  it.todo("prefills damage calcs from both Rosters via @smogon/calc");
});
