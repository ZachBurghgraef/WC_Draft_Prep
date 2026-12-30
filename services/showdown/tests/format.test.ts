import { createRequire } from "node:module";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOverlay } from "./overlay";

const SCRIMMAGE_FORMAT = "gen9wcdraftscrimmage";

// Seam: the real validator and simulator, with our format file copied in as the Docker image does.
const require = createRequire(import.meta.url);
const { Refused } = require("../chat-plugins/wcd-league-api.js") as {
  Refused: new (status: number, detail?: object) => Error;
};
const { MATCH_FORMAT, messages } = require("../chat-plugins/wcd-league-battles.js") as {
  MATCH_FORMAT: string;
  messages: Record<string, unknown>;
};

interface PokemonSet {
  species: string;
  dynamaxLevel?: number;
  [key: string]: unknown;
}
interface Format {
  exists: boolean;
  searchShow: boolean;
  ruleset: string[];
  banlist: string[];
}
interface Sim {
  Dex: { formats: { get: (id: string) => Format } };
  Battle: new (options: object) => {
    log: string[];
    sides: { pokemon: { canTerastallize: string | null }[] }[];
    choose: (side: string, choice: string) => boolean;
  };
  TeamValidator: { get: (id: string) => { validateTeam: (team: PokemonSet[]) => string[] | null } };
  Teams: { pack: (team: PokemonSet[]) => string; unpack: (team: string) => PokemonSet[] };
}
let dir: string;
let sim: Sim;

beforeAll(() => {
  dir = buildOverlay("");
  sim = require(join(dir, "dist/sim")) as Sim;
});
afterAll(() => rmSync(join(dir, ".."), { recursive: true, force: true }));

const set = (species: string, ability: string, more: object = {}): PokemonSet => ({
  name: "",
  species,
  ability,
  item: "Leftovers",
  moves: ["protect"],
  nature: "Hardy",
  evs: { hp: 4 },
  level: 100,
  teraType: "Ghost",
  ...more,
});
const garchomp = (more: object = {}) => set("Garchomp", "Rough Skin", more);
const blissey = (more: object = {}) => set("Blissey", "Natural Cure", more);
const check = (...team: PokemonSet[]) => sim.TeamValidator.get(MATCH_FORMAT).validateTeam(team);

describe("[Gen 9] WC Draft Match", () => {
  it("is a format of its own, kept out of the ladder", () => {
    const format = sim.Dex.formats.get(MATCH_FORMAT);
    expect(format.exists).toBe(true);
    expect(format.searchShow).toBe(false);
  });

  it("has a scrimmage beside it with the same rules, where anyone may terastallize", () => {
    const [match, scrimmage] = [MATCH_FORMAT, SCRIMMAGE_FORMAT].map((f) => sim.Dex.formats.get(f));
    expect(scrimmage).toMatchObject({ exists: true, searchShow: false });
    expect([scrimmage!.ruleset, scrimmage!.banlist]).toEqual([match!.ruleset, match!.banlist]);
    const team = [garchomp({ dynamaxLevel: 0 })];
    const players = { p1: { name: "Misty", team }, p2: { name: "Brock", team } };
    const battle = new sim.Battle({ formatid: SCRIMMAGE_FORMAT, ...players });
    expect(battle.sides[0]!.pokemon[0]!.canTerastallize).toBe("Ghost");
  });

  it("uses Showdown's [Gen 9] Draft clauses", () => {
    expect(check(garchomp(), blissey())).toBeNull();
    expect(check(garchomp({ moves: ["fissure"] }))?.join()).toMatch(/OHKO/);
    expect(check(garchomp({ moves: ["doubleteam"] }))?.join()).toMatch(/Evasion/);
  });

  it("doesn't allow made-up Pokémon, which Showdown's draft rules do", () => {
    const syclant = set("Syclant", "Compound Eyes", { moves: ["icebeam"] });
    expect(check(syclant)?.join()).toMatch(/Syclant|CAP/);
  });

  it("only lets Tera Captains terastallize, and shows their Tera Types at team preview", () => {
    const { Battle, Teams } = sim;
    // Packed and unpacked, as the server hands Teams to the simulator.
    const team = (...sets: PokemonSet[]) => Teams.unpack(Teams.pack(sets));
    const battle = new Battle({
      formatid: MATCH_FORMAT,
      p1: { name: "Misty", team: team(garchomp({ dynamaxLevel: 0 }), blissey()) },
      p2: { name: "Brock", team: team(garchomp({ dynamaxLevel: 0 })) },
    });
    expect(battle.sides.map((s) => s.pokemon.map((p) => p.canTerastallize))).toEqual([
      [null, "Ghost"],
      [null],
    ]);
    const preview = battle.log.filter((l) => l.includes("Tera Captains"));
    expect(preview).toEqual([
      `|raw|Misty's Tera Captains: <psicon pokemon="blissey" /><psicon type="Ghost" />`,
      "|raw|Brock's Tera Captains: none",
    ]);
    battle.choose("p1", "team 12");
    battle.choose("p2", "team 1");
    expect(battle.choose("p1", "move 1 terastallize")).toBe(false);
    expect(battle.choose("p1", "move 1")).toBe(true);
  });
});

describe("checking a Team before a Match", () => {
  const plugin = require("../chat-plugins/wcd-league-battles.js") as {
    checkTeams: (opts: object) => () => void;
  };

  async function prep(checkTeam: () => Promise<unknown>, formatid = MATCH_FORMAT) {
    const { Teams } = sim;
    class Ladder {
      formatid = formatid;
      prepBattle(connection: object) {
        void connection;
        // A Coach who tries to make their own Pokémon a Tera Captain.
        const team = Teams.pack([garchomp({ dynamaxLevel: 10 }), blissey({ dynamaxLevel: 0 })]);
        return Promise.resolve({ userid: "misty", settings: { team } });
      }
    }
    plugin.checkTeams({ Ladder, Teams, checkTeam, log: () => {} });
    const popup = vi.fn();
    const ready = await new Ladder().prepBattle({ popup });
    return { popup, team: ready && Teams.unpack(ready.settings.team) };
  }

  it("asks the API about the Team", async () => {
    const checkTeam = vi.fn(() => Promise.resolve({ problems: [], may_tera: [] }));
    const { popup, team } = await prep(checkTeam);
    expect(checkTeam).toHaveBeenCalledWith("misty", [
      expect.objectContaining({ species: "Garchomp", ability: "Rough Skin", moves: ["Protect"] }),
      expect.objectContaining({ species: "Blissey" }),
    ]);
    expect(team).toHaveLength(2);
    expect(popup).not.toHaveBeenCalled();
  });

  it("refuses a Team the API has problems with, and says what they are", async () => {
    const problems = ["Garchomp isn't on your roster."];
    const { popup, team } = await prep(() => Promise.resolve({ problems, may_tera: [] }));
    expect(team).toBeNull();
    expect(popup.mock.calls[0]?.[0]).toContain(problems[0]);
  });

  it("refuses when the API doesn't answer, and refuses custom rules", async () => {
    const down = await prep(() => Promise.reject(new Error("ECONNREFUSED")));
    expect(down.team).toBeNull();
    expect(down.popup).toHaveBeenCalledWith(messages.unavailable);
    const ok = () => Promise.resolve({ problems: [], may_tera: [] });
    const custom = await prep(ok, `${MATCH_FORMAT}@@@!Team Preview`);
    expect(custom.team).toBeNull();
    expect(custom.popup).toHaveBeenCalledWith(messages.customRules);
  });

  it("leaves scrimmages alone", async () => {
    const checkTeam = vi.fn();
    expect((await prep(checkTeam, SCRIMMAGE_FORMAT)).team).toHaveLength(2);
    expect(checkTeam).not.toHaveBeenCalled();
  });
});

describe("starting a Match", () => {
  const plugin = require("../chat-plugins/wcd-league-battles.js") as {
    startMatches: (opts: object) => () => void;
  };
  const fine = { problems: [], may_tera: [] as number[] };
  const answer = { match_id: 7, season_name: "Season 2", week_number: 3, p1: fine, p2: fine };

  async function begin(startMatch: () => Promise<unknown>, formatid = MATCH_FORMAT) {
    const { Teams } = sim;
    // Misty tries to make her own Pokémon a Tera Captain.
    const team = Teams.pack([garchomp({ dynamaxLevel: 10 }), blissey({ dynamaxLevel: 0 })]);
    const readies = ["misty", "surge"].map((userid) => ({ userid, formatid, settings: { team } }));
    const users = { misty: { name: "Misty", popup: vi.fn() }, surge: { name: "Surge", popup: vi.fn() } };
    const lines: string[] = [];
    const room = {
      battle: {} as { wcdMatch?: { id: number } },
      add: (line: string) => (lines.push(line), { update: () => {} }),
    };
    const original = vi.fn(() => room);
    const Ladders = { match: original as (r: typeof readies) => unknown };
    const Users = { get: (id: "misty" | "surge") => users[id] };
    plugin.startMatches({ Ladders, Users, Teams, startMatch, log: () => {} });
    await Ladders.match(readies);
    return {
      started: original.mock.calls.length === 1,
      room,
      lines,
      captains: readies.map((r) => Teams.unpack(r.settings.team)!.map((p) => p.dynamaxLevel)),
      told: [users.misty, users.surge].map((u) => String(u.popup.mock.calls[0]?.[0] ?? "")),
    };
  }

  it("asks which one it is, says so, and lets that Season's Tera Captains terastallize", async () => {
    const startMatch = vi.fn(() => Promise.resolve({ ...answer, p2: { ...fine, may_tera: [1] } }));
    const { started, room, lines, captains } = await begin(startMatch);
    expect(startMatch).toHaveBeenCalledWith(
      { name: "Misty", team: [expect.objectContaining({ species: "Garchomp" }), expect.anything()] },
      { name: "Surge", team: [expect.anything(), expect.anything()] },
    );
    expect(started).toBe(true);
    expect(room.battle.wcdMatch?.id).toBe(7);
    expect(lines.join()).toContain("This is your Season 2 week 3 match.");
    expect(captains).toEqual([
      [0, 0],
      [0, 10],
    ]);
  });

  it("doesn't start one that nobody pressed Play for, and tells both", async () => {
    const message = 'Surge has to press "Play this match" first.';
    const { started, told } = await begin(() =>
      Promise.reject(new Refused(409, { code: "no-pass", message })),
    );
    expect(started).toBe(false);
    for (const text of told) expect(text).toContain(message);
  });

  it("doesn't start with a Team from another Season, and tells only its Coach why", async () => {
    const p2 = { problems: ["Garchomp isn't on your roster."], may_tera: [] };
    const { started, told } = await begin(() => Promise.resolve({ ...answer, p2 }));
    expect(started).toBe(false);
    expect(told[0]).toBe(messages.theirTeam("Surge"));
    expect(told[1]).toContain("Garchomp isn't on your roster.");
  });

  it("doesn't start when the API doesn't answer", async () => {
    const { started, told } = await begin(() => Promise.reject(new Error("ECONNREFUSED")));
    expect(started).toBe(false);
    expect(told).toEqual([messages.unavailable, messages.unavailable]);
  });

  it("leaves scrimmages alone", async () => {
    const startMatch = vi.fn();
    expect((await begin(startMatch, SCRIMMAGE_FORMAT)).started).toBe(true);
    expect(startMatch).not.toHaveBeenCalled();
  });
});
