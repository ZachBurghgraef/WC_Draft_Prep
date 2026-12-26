import { describe, expect, it } from "vitest";
import shared from "../../../../../shared/draft-rules.json";
import { draftRules, limitsOf, type Limits, type Roster } from "./draft-rules";
import type { DraftMon, SeasonSettings } from "./types";

// The rules behind the planner, the pick panel, the Tera Captain picker and the trade form.

const mons: DraftMon[] = Object.entries(shared.pokemon).map(([id, p]) => ({
  id,
  name: p.name,
  sprite: id,
  types: [],
  species: String(p.number),
  points: p.points,
  teraPoints: p.tera_points,
  banned: "banned" in p,
}));
const find = (id: string) => mons.find((m) => m.id === id)!;
const roster = (ids: string[], captains: string[] = []): Roster => ({
  mons: ids.map(find),
  captains,
});
const limits = limitsOf(shared.limits as SeasonSettings);

describe("the cases shared with the API", () => {
  type Case = { roster: string[]; captains?: string[]; rival?: string[] };
  const setUp = (c: Case) => ({
    rules: draftRules(limits, mons, new Set([...c.roster, ...(c.rival ?? [])])),
    mine: roster(c.roster, c.captains),
  });

  it.each(shared.picks)("pick: $name", (c) => {
    const { rules, mine } = setUp(c);
    const [mon, captain] = [find(c.pick), c.captain ?? false];
    expect(rules.whyNotPick(mine, mon, captain)?.code ?? null).toBe(c.refused);
    if (c.refused !== null) return;
    const after = rules.tally({
      mons: [...mine.mons, mon],
      captains: captain ? [...mine.captains, mon.id] : mine.captains,
    });
    expect(after.pointsLeft).toBe(c.points_left);
    if (c.most_for_next_pick !== undefined) expect(after.mostForNext).toBe(c.most_for_next_pick);
  });

  it.each(shared.captains)("Tera Captains: $name", (c) => {
    const { rules, mine } = setUp(c);
    const named = { ...mine, captains: c.choose };
    expect(rules.whyNotCaptains(named)?.code ?? null).toBe(c.refused);
    if (c.refused === null) expect(rules.tally(named).pointsLeft).toBe(c.points_left);
  });

  it.each(shared.trades)("trade: $name", (c) => {
    const { rules, mine } = setUp(c);
    expect(rules.whyNotTrade(mine, c.drop, find(c.add))?.code ?? null).toBe(c.refused);
    if (c.refused !== null) return;
    const kept = rules.dropping(mine, c.drop);
    const after = rules.tally({ ...kept, mons: [...kept.mons, find(c.add)] });
    expect(after.pointsLeft).toBe(c.points_left);
  });
});

describe("planning a board", () => {
  const rules = draftRules(limits, mons);

  it("stops at a full Roster", () => {
    const full = roster(["toxapex", "pelipper", "pikachu"]);
    expect(rules.whyNotPick(full, find("sentret"))?.code).toBe("roster-full");
  });

  it("offers one that only fits at a lower captain price as a Tera Captain", () => {
    const mine = roster(["kingambit", "pelipper"]);
    expect(rules.waysToPick(mine, find("ditto"))).toEqual({ refused: null, captainOnly: true });
    expect(rules.waysToPick(mine, find("garchomp")).refused?.code).toBe("over-budget");
  });

  it("makes one already there a Tera Captain only if the Roster can still be filled", () => {
    expect(rules.whyNotCaptain(roster(["kingambit"]), find("kingambit"))).toBeNull();
    const tight = roster(["kingambit", "pelipper", "sentret"]);
    expect(rules.whyNotCaptain(tight, find("kingambit"))).toBeNull();
    const short = roster(["rotomwash", "kingambit"]);
    expect(rules.whyNotCaptain(short, find("rotomwash"))?.code).toBe("cannot-fill-roster");
  });

  it("has no prices to go by before there's a Season", () => {
    const none = draftRules({ ...limits, pointBudget: null }, mons);
    expect(none.tally(roster(["kingambit"])).pointsLeft).toBeNull();
    expect(none.whyNotPick(roster(["kingambit"]), find("magikarp"))).toBeNull();
    expect(none.whyNotPick(roster(["rotomwash"]), find("rotommow"))?.code).toBe("same-species");
  });
});

describe("a board that stopped being allowed", () => {
  const problems = (mine: Roster, changed: Partial<Limits> = {}) =>
    draftRules({ ...limits, ...changed }, mons).problems(mine);

  it("has no problems while it still is", () => {
    expect(problems(roster([]))).toEqual([]);
    expect(problems(roster(["kingambit", "toxapex", "pikachu"], ["kingambit"]))).toEqual([]);
  });

  it("says which Pokémon are the problem", () => {
    const found = problems(roster(["rotomwash", "rotommow", "koraidon"]));
    expect(found.map((p) => p.ids)).toEqual([["rotomwash"], ["rotommow"], ["koraidon"]]);
    expect(found[0]?.message).toBe("another forme of Rotom-Mow, which you have");
  });

  it("says what's wrong with it as a whole", () => {
    const mine = roster(["kingambit", "toxapex", "pikachu"], ["kingambit", "toxapex"]);
    expect(problems(mine, { rosterSize: 2, pointBudget: 18 }).map((p) => p.message)).toEqual([
      "This has 3 Pokémon, and a roster is 2.",
      "Tera Captains: your Tera Captains would cost 19 together, and the limit is 15.",
      "This is 2 over budget.",
    ]);
    expect(problems(roster(["kingambit"]), { pointBudget: 11 })).toEqual([
      { ids: [], message: "1 left isn't enough for 2 more Pokémon." },
    ]);
  });
});
