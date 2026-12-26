import { createRequire } from "node:module";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOverlay } from "./overlay";

// Seam: the real validator and simulator, with our format file copied in as the Docker image does.
const require = createRequire(import.meta.url);
const { MATCH_FORMAT, messages } = require("../chat-plugins/wcd-league-battles.js") as {
  MATCH_FORMAT: string;
  messages: Record<string, unknown>;
};

interface PokemonSet {
  species: string;
  dynamaxLevel?: number;
  [key: string]: unknown;
}
interface Sim {
  Dex: { formats: { get: (id: string) => { exists: boolean; searchShow: boolean } } };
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

  it("asks the API about the Team, and marks who may terastallize", async () => {
    const checkTeam = vi.fn(() => Promise.resolve({ problems: [], may_tera: [1] }));
    const { popup, team } = await prep(checkTeam);
    expect(checkTeam).toHaveBeenCalledWith("misty", [
      expect.objectContaining({ species: "Garchomp", ability: "Rough Skin", moves: ["Protect"] }),
      expect.objectContaining({ species: "Blissey" }),
    ]);
    expect(team?.map((p) => p.dynamaxLevel)).toEqual([0, 10]);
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

  it("leaves practice alone", async () => {
    const checkTeam = vi.fn();
    expect((await prep(checkTeam, "gen9draft")).team).toHaveLength(2);
    expect(checkTeam).not.toHaveBeenCalled();
  });
});
