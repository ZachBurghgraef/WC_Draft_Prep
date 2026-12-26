import { describe, expect, it } from "vitest";
import { getFormat, type GameFormat } from "@/lib/format";
import { fakeFormat, fakeSpecies } from "@/test/fake-format";
import { dependableAttacks } from "./attacks";
import { averageStats, sortByStat, statLevel } from "./base-stats";
import { parseBoost, setups, type BoostStages } from "./boosts";
import { matchupOf, SAMPLE_MATCHUP } from "./matchup";
import { findPins, type HitTera } from "./pins";
import { parseTeras } from "./tera";
import { boostThreats, rosterThreats, teraEffect } from "./threats";
import { stabCoverage } from "./stab-coverage";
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

describe("damage (from @smogon/calc)", () => {
  it("matches the numbers checked for Choice Band Hoopa-Unbound on Slowking-Galar", () => {
    const format = getFormat();
    const damage = (item: string | undefined, move: string) => {
      const { low, high } = format.damage(
        {
          species: "Hoopa-Unbound",
          item: "Choice Band",
          nature: "Adamant",
          evs: { atk: 252 },
        },
        { species: "Slowking-Galar", item, nature: "Impish", evs: { hp: 252, def: 252 } },
        move,
      );
      return [Math.floor(low * 100), Math.floor(high * 100)];
    };
    expect(damage("Leftovers", "Knock Off")).toEqual([128, 151]);
    expect(damage(undefined, "Knock Off")).toEqual([85, 102]);
    expect(damage("Colbur Berry", "Knock Off")).toEqual([64, 75]);
    expect(damage("Leftovers", "Hyperspace Fury")).toEqual([132, 156]);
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
    const { species: roster } = matchupOf(SAMPLE_MATCHUP).you;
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

describe("Pins", () => {
  const pinsOn = async (attacker: string, target: string) => {
    const format = getFormat();
    const from = species(format, attacker);
    return findPins(format, from, await dependableAttacks(format, from), species(format, target));
  };
  const pin = async (attacker: string, target: string, move: string) =>
    (await pinsOn(attacker, target)).find((found) => found.move === move);

  it("finds Zach's example, Hoopa-Unbound's Knock Off on Slowking-Galar", async () => {
    // A Life Orb is already enough, so the Choice Band he named isn't needed.
    expect(await pin("Hoopa-Unbound", "Slowking-Galar", "Knock Off")).toMatchObject({
      nature: "Adamant",
      evs: "252 Atk",
      item: "Life Orb",
      low: 111,
      high: 131,
      brokenBy: ["Colbur Berry", "holding no item", "+1 Defense"],
    });
  });

  it("lists every move that is one, with sure hits and easy items first", async () => {
    const found = await pinsOn("Hoopa-Unbound", "Slowking-Galar");
    expect(found.length).toBeGreaterThan(1);
    expect(found[0]).toMatchObject({ move: "Hyperspace Fury", item: "Life Orb", accuracy: 100 });
    expect(found.map((p) => p.move)).toContain("Knock Off");
    const accuracies = found.map((p) => p.accuracy);
    expect(accuracies).toEqual(accuracies.toSorted((a, b) => b - a));
  });

  it("puts a more accurate move of the same type beside one that can miss", async () => {
    const blast = await pin("Hoopa-Unbound", "Tyranitar", "Focus Blast");
    expect(blast).toMatchObject({ accuracy: 70, safer: { accuracy: 100 } });
    const format = getFormat();
    expect(format.move(blast?.safer?.move ?? "")?.attack?.type).toBe("Fighting");
    expect((await pin("Hoopa-Unbound", "Slowking-Galar", "Knock Off"))?.safer).toBeNull();
  });

  it("names an ability that breaks it, and finds none if every ability does", async () => {
    // Azumarill could have Huge Power instead of Sap Sipper. Rotom-Wash always levitates.
    const found = await pin("Rillaboom", "Azumarill", "Wood Hammer");
    expect(found?.brokenBy).toContain("Sap Sipper");
    expect(await pin("Garchomp", "Rotom-Wash", "Earthquake")).toBeUndefined();
  });

  it("holds an ordinary item for Any item, so Acrobatics isn't doubled", async () => {
    // It would knock Breloom out while holding nothing, which isn't the same as any item.
    expect((await pin("Talonflame", "Breloom", "Acrobatics"))?.item).toBe("Choice Band");
  });

  it("doesn't count a hit that Disguise takes", async () => {
    expect(await pin("Gholdengo", "Mimikyu", "Make It Rain")).toBeUndefined();
  });

  it("leaves out moves that can't just be used each turn", async () => {
    const format = getFormat();
    const names = async (name: string) =>
      (await dependableAttacks(format, species(format, name))).map((move) => move.name);
    const hoopa = await names("Hoopa-Unbound");
    expect(hoopa).toContain("Focus Blast");
    expect(hoopa).not.toContain("Hyper Beam");
    expect(hoopa).not.toContain("Phantom Force");
    expect(await names("Weavile")).not.toContain("Fake Out");
  });
});

describe("Tera", () => {
  const tera = async (
    attacker: string,
    target: string,
    teras: { roster?: string; targets?: string },
  ) => {
    const format = getFormat();
    const [from, to] = [species(format, attacker), species(format, target)];
    const before = await rosterThreats(format, [from], [to]);
    const changed = {
      roster: teras.roster ? [{ pokemon: attacker, type: teras.roster }] : [],
      targets: teras.targets ? [{ pokemon: target, type: teras.targets }] : [],
    };
    const after = await rosterThreats(format, [from], [to], changed, before);
    return { threat: after[0]!, effect: teraEffect(before[0]!, after[0]!) };
  };

  it("adds the attacker's Tera type to its STAB types and to Tera Blast", async () => {
    const { threat, effect } = await tera("Hoopa-Unbound", "Tyranitar", { roster: "Fighting" });
    expect(threat.coverage.types).toEqual(["Psychic", "Dark", "Fighting"]);
    expect(threat.coverage).toMatchObject({ neutral: 1, superEffective: 1, resisters: [] });
    expect(effect.neutralBefore).toBe(0);
    const blast = threat.targets[0]?.pins.find((p) => p.move === "Tera Blast");
    expect(blast).toMatchObject({ type: "Fighting", nature: "Modest" });
    expect(effect.targets["Tyranitar"]?.gained).toContain("Tera Blast");
  });

  it("makes a target defend with only its Tera type", async () => {
    // Fighting does 4x to Rock and Dark, and nothing to Ghost.
    const { threat, effect } = await tera("Hoopa-Unbound", "Tyranitar", { targets: "Ghost" });
    expect(threat.targets[0]?.pins.map((p) => p.type)).not.toContain("Fighting");
    expect(effect.targets["Tyranitar"]?.lost.map((m) => m.name)).toContain("Focus Blast");
    expect(effect.targets["Tyranitar"]?.gained).toContain("Knock Off");
  });

  it("leaves a Stellar Pokémon's own types alone", async () => {
    const { threat } = await tera("Hoopa-Unbound", "Tyranitar", {
      roster: "Stellar",
      targets: "Stellar",
    });
    expect(threat.coverage.types).toEqual(["Psychic", "Dark"]);
    expect(threat.coverage.resisters.map((r) => r.name)).toEqual(["Tyranitar"]);
  });

  it("only accepts a Tera that a Pokémon on the Roster could have", () => {
    const format = getFormat();
    const roster = [species(format, "Weavile"), species(format, "Ogerpon-Wellspring")];
    const ice = { pokemon: "Weavile", type: "Ice" };
    const water = { pokemon: "Ogerpon-Wellspring", type: "Water" };
    expect(parseTeras(format, roster, "Weavile:Ice")).toEqual([ice]);
    expect(parseTeras(format, roster, ["Weavile:Ice", "Ogerpon-Wellspring:Water"])).toEqual([
      ice,
      water,
    ]);
    // Ogerpon only has one type to pick, and a Pokémon can't have two.
    const wrong = ["", "Weavile", "Weavile:Cheese", "Garchomp:Ice", "Ogerpon-Wellspring:Fire"];
    expect(parseTeras(format, roster, wrong)).toEqual([]);
    expect(parseTeras(format, roster, undefined)).toEqual([]);
    expect(parseTeras(format, roster, ["Weavile:Ice", "Weavile:Fire"])).toEqual([ice]);
  });
});

describe("Pins after a boost", () => {
  const boosted = async (
    attacker: string,
    target: string,
    stages: BoostStages,
    teras: { roster?: { pokemon: string; type: string }[] } = {},
  ) => {
    const format = getFormat();
    const [from, to] = [[species(format, attacker)], [species(format, target)]];
    const before = await rosterThreats(format, from, to, teras);
    const [after] = await boostThreats(format, from, to, teras, stages, before);
    return { before: before[0]!, after: after! };
  };
  const waysOf = async (name: string, tera?: string) => {
    const format = getFormat();
    const from = species(format, name);
    const found = await setups(format, from, await dependableAttacks(format, from, tera), tera);
    return Object.fromEntries(
      found.map(({ stat, moves }) => [stat, moves.map((m) => [m.name, m.stages])]),
    );
  };

  it("names the moves each Pokémon can boost with, and how far one use goes", async () => {
    const garchomp = await waysOf("Garchomp");
    expect(garchomp.atk).toContainEqual(["Swords Dance", 2]);
    expect(garchomp.spa).toEqual([]);
    expect((await waysOf("Dragonite")).atk).toContainEqual(["Dragon Dance", 1]);
    // Only Body Press attacks with Defense.
    expect((await waysOf("Corviknight")).def).toContainEqual(["Iron Defense", 2]);
    expect(Object.keys(garchomp)).toEqual(["atk", "spa"]);
  });

  it("knows the boosts that Showdown keeps as code", () => {
    const format = getFormat();
    const boosts = (move: string, name: string, tera?: string) =>
      format.selfBoosts(format.move(move)!, species(format, name), tera);
    expect(boosts("Belly Drum", "Azumarill")).toEqual({ atk: 6 });
    expect(boosts("Curse", "Tyranitar")).toEqual({ atk: 1, def: 1 });
    expect(boosts("Curse", "Dragapult")).toEqual({});
    expect(boosts("Curse", "Tyranitar", "Ghost")).toEqual({});
    expect(boosts("Shell Smash", "Cloyster")).toEqual({ atk: 2, spa: 2, spe: 2 });
    expect(boosts("Torch Song", "Skeledirge")).toEqual({ spa: 1 });
    // Only sometimes, or on the target.
    expect(boosts("Charge Beam", "Magnezone")).toEqual({});
    expect(boosts("Swagger", "Tyranitar")).toEqual({});
  });

  it("adds Pins to a stat the Pokémon can raise, without a Choice item", async () => {
    const { after } = await boosted("Garchomp", "Tyranitar", 2);
    const quake = (threat: typeof after) =>
      threat.targets[0]?.pins.find((p) => p.move === "Earthquake");
    const others = after.targets[0]?.pins.filter((p) => p.boost) ?? [];
    expect(quake(after)).toMatchObject({ boost: { stat: "atk", stages: 2 }, evs: "252 Atk" });
    expect(quake(after)!.low).toBeGreaterThanOrEqual(100);
    expect(others.filter((p) => p.item?.startsWith("Choice"))).toEqual([]);
    expect(after.boost.gained["Tyranitar"]!.length).toBeGreaterThan(0);
    const pinless = new Set(after.pinless.map((m) => m.name));
    expect(after.boost.gained["Tyranitar"]!.filter((move) => pinless.has(move))).toEqual([]);
  });

  it("leaves attacks alone if nothing raises their stat", async () => {
    const { before, after } = await boosted("Garchomp", "Slowking-Galar", 2);
    const special = (threat: typeof before) =>
      threat.targets[0]?.pins.filter((p) => p.evs === "252 SpA");
    expect(special(after)).toEqual(special(before));
    const none = await boosted("Rotom-Wash", "Garchomp", 1);
    expect(none.after.boost.gained["Garchomp"]).toBeDefined();
  });

  it("never loses a Pin, and +2 has every Pin that +1 has", async () => {
    const { format, you, opponent } = matchupOf(SAMPLE_MATCHUP);
    const base = await rosterThreats(format, you.species, opponent.species);
    const at = (stages: BoostStages) =>
      boostThreats(format, you.species, opponent.species, {}, stages, base);
    const all = (threats: typeof base) =>
      threats.flatMap((t) =>
        t.targets.flatMap((o) => o.pins.map((p) => [t.name, o.name, p.move].join())),
      );
    const [none, one, two] = [all(base), all(await at(1)), all(await at(2))];
    expect(none.filter((pin) => !one.includes(pin))).toEqual([]);
    expect(one.filter((pin) => !two.includes(pin))).toEqual([]);
    expect(two.length).toBeGreaterThan(one.length);
    expect(one.length).toBeGreaterThan(none.length);
  });

  it("says that Unaware gets around it", async () => {
    const { after } = await boosted("Garchomp", "Clefable", 2);
    const gained = after.targets[0]!.pins.filter((p) =>
      after.boost.gained["Clefable"]!.includes(p.move),
    );
    expect(gained.length).toBeGreaterThan(0);
    expect(gained.filter((p) => !p.brokenBy.includes("Unaware"))).toEqual([]);
  });

  it("works on top of Tera", async () => {
    const teras = { roster: [{ pokemon: "Garchomp", type: "Fire" }] };
    const { after } = await boosted("Garchomp", "Amoonguss", 2, teras);
    const blast = after.targets[0]?.pins.find((p) => p.move === "Tera Blast");
    expect(blast).toMatchObject({ type: "Fire", boost: { stat: "atk", stages: 2 } });
  });

  it("only reads +1 and +2 from the address", () => {
    expect(["1", "2", "3", "", undefined, ["1", "2"]].map(parseBoost)).toEqual([
      1,
      2,
      null,
      null,
      null,
      null,
    ]);
  });
});

describe("Pokémon that change form in battle", () => {
  const pins = async (attacker: string, target: string, tera: HitTera = {}) => {
    const format = getFormat();
    const from = species(format, attacker);
    const attacks = await dependableAttacks(format, from, tera.attacker);
    return findPins(format, from, attacks, species(format, target), tera);
  };
  const cudgel = async (attacker: string, target: string, tera?: HitTera) =>
    (await pins(attacker, target, tera)).find((p) => p.move === "Ivy Cudgel");

  it("keeps Ogerpon's mask on, and gives Ivy Cudgel the mask's type", async () => {
    const found = await pins("Ogerpon-Hearthflame", "Scizor");
    expect(found.length).toBeGreaterThan(0);
    expect(new Set(found.map((p) => p.item))).toEqual(new Set(["Hearthflame Mask"]));
    expect(found.find((p) => p.move === "Ivy Cudgel")?.type).toBe("Fire");
  });

  it("raises Hearthflame Ogerpon's Attack once it Terastallizes", async () => {
    const before = await cudgel("Ogerpon-Hearthflame", "Scizor");
    const after = await cudgel("Ogerpon-Hearthflame", "Scizor", { attacker: "Fire" });
    // Its Fire STAB goes from 1.5x to 2x, and +1 Attack adds half again.
    expect((after?.low ?? 0) / (before?.low ?? 1)).toBeCloseTo(2, 1);
  });

  it("raises Wellspring Ogerpon's Special Defense, and takes away Water Absorb", () => {
    const format = getFormat();
    const form = format.battleForm(species(format, "Ogerpon-Wellspring"), "Water");
    expect(form.abilities).toEqual(["Embody Aspect (Wellspring)"]);
    const taken = (name: string, ability: string, tera?: string) =>
      format.damage(
        { species: "Hoopa-Unbound", nature: "Modest", evs: { spa: 252 } },
        { species: name, ability, tera, item: "Wellspring Mask", nature: "Calm", evs: { hp: 252 } },
        "Dark Pulse",
      ).high;
    const drop =
      taken(form.name, form.abilities[0]!, "Water") / taken("Ogerpon-Wellspring", "Water Absorb");
    expect(drop).toBeCloseTo(2 / 3, 1);
  });

  it("can't save a masked Ogerpon with another item", async () => {
    const found = await pins("Sneasler", "Ogerpon-Wellspring");
    const ways = found.flatMap((p) => p.brokenBy);
    expect(found.length).toBeGreaterThan(0);
    expect(ways.filter((way) => /Berry|Vest|item/.test(way))).toEqual([]);
  });

  it("gives Terapagos its Terastal stats and Tera Shell, until it Terastallizes", () => {
    const format = getFormat();
    const terapagos = species(format, "Terapagos");
    expect(format.battleForm(terapagos).abilities).toEqual(["Tera Shell"]);
    expect(format.battleForm(terapagos, "Stellar").abilities).not.toContain("Tera Shell");
  });

  it("makes Tera Starstorm Stellar once Terapagos Terastallizes", async () => {
    const format = getFormat();
    const type = async (tera?: string) =>
      (await dependableAttacks(format, species(format, "Terapagos"), tera)).find(
        (move) => move.name === "Tera Starstorm",
      )?.attack.type;
    expect(await type()).toBe("Normal");
    expect(await type("Stellar")).toBe("Stellar");
    expect(format.teraTypes("Terapagos")).toEqual(["Stellar"]);
  });
});

describe("STAB coverage", () => {
  const cover = async (attacker: string, ...team: string[]) => {
    const format = getFormat();
    const from = species(format, attacker);
    const attacks = await dependableAttacks(format, from);
    return stabCoverage(
      format,
      from,
      attacks,
      team.map((name) => species(format, name)),
    );
  };

  it("counts with the better STAB type and names what resists both", async () => {
    const result = await cover("Hoopa-Unbound", "Tyranitar", "Toxapex", "Tinkaton", "Clefable");
    expect(result).toMatchObject({ types: ["Psychic", "Dark"], neutral: 2, superEffective: 1 });
    expect(result.resisters.map((r) => r.name)).toEqual(["Tyranitar", "Tinkaton"]);
  });

  it("says which ability a Pokémon needs to resist", async () => {
    const { resisters } = await cover("Garchomp", "Orthworm", "Bronzong", "Clefable");
    expect(resisters).toMatchObject([
      { name: "Orthworm", multiplier: 0.5, ability: "Earth Eater" },
      { name: "Bronzong", multiplier: 0.5, ability: "Levitate" },
    ]);
  });

  it("leaves out Terapagos's Tera Shell, so only its Normal type counts", async () => {
    const fighting = await cover("Iron Valiant", "Terapagos"); // Fairy and Fighting
    expect(fighting).toMatchObject({ resisters: [], neutral: 1, superEffective: 1 });
    const ground = await cover("Garchomp", "Terapagos"); // Dragon and Ground
    expect(ground).toMatchObject({ resisters: [], neutral: 1, superEffective: 0 });
    const ghost = await cover("Dragapult", "Terapagos"); // Dragon and Ghost
    expect(ghost).toMatchObject({ resisters: [], neutral: 1, superEffective: 0 });
  });

  it("lists the strongest move of each other type, and marks what answers a resister", async () => {
    const { others } = await cover("Hoopa-Unbound", "Tyranitar");
    expect(others.slice(0, 4).map((move) => move.name)).toEqual([
      "Focus Blast",
      "Gunk Shot",
      "Energy Ball",
      "Thunderbolt",
    ]);
    expect(others[0]).toMatchObject({
      type: "Fighting",
      accuracy: 70,
      answers: [{ name: "Tyranitar" }],
    });
    expect(others[0]?.safer).toMatchObject({ accuracy: 100 });
    expect(others[3]?.safer).toBeNull();
    expect(others[1]?.answers).toEqual([]);
    const types = others.map((move) => move.type);
    expect(new Set(types).size).toBe(types.length);
  });

  it("doesn't mark a move that only does normal damage to a resister", async () => {
    const { others } = await cover("Hoopa-Unbound", "Tinkaton"); // Steel and Fairy
    const answers = (name: string) => others.find((move) => move.name === name)?.answers;
    expect(answers("Focus Blast")).toEqual([]);
    expect(answers("Thunderbolt")).toEqual([]);
    expect(others.find((move) => move.type === "Fire")?.answers).toMatchObject([
      { name: "Tinkaton" },
    ]);
  });
});

describe("prep sheet (M5)", () => {
  it.todo("lists the opponent's current Roster");
  it.todo("prefills damage calcs from both Rosters via @smogon/calc");
});
