import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createSign, generateKeyPairSync } from "node:crypto";
import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { buildOverlay, startOverlay, type OverlayServer } from "./overlay";
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import shared from "../../../shared/battle-server-api.json";

// Runs the real pinned Showdown with our overlay. Logins are signed with a test key that the
// server is configured to trust in place of the main Showdown login server's, so "registered"
// names can be tested offline.
const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const KEY = "e2e-battle-server-key";

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const s = createServer().listen(0, "127.0.0.1", () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

/** A stand-in for the API: Misty, Erika and Surge are linked; "ash" has a link request with code ABC234. */
const LINKED = ["misty", "erika", "surge"];
interface Report {
  p1: string;
  p2: string;
  teams: Record<"p1" | "p2", { species: string; evs: { hp: number }; tera_type: string | null }[]>;
  spectator_view: string;
  full_log: string;
  input_log: string;
}
function fakeApi(): Promise<{ server: Server; url: string; calls: string[]; reports: Report[]; practices: string[] }> {
  const calls: string[] = [];
  const reports: Report[] = [];
  const practices: string[] = [];
  const server = createServer((req, res) => {
    calls.push(req.url ?? "");
    if (req.headers["x-wcd-battle-server-key"] !== KEY) {
      res.writeHead(401).end();
      return;
    }
    if (req.method === "POST") {
      let raw = "";
      req.on("data", (d: Buffer) => (raw += d.toString()));
      req.on("end", () => {
        const answer = (status: number, body: object) => {
          res.writeHead(status, { "content-type": "application/json" });
          res.end(JSON.stringify(body));
        };
        if (req.url === "/battle-server/team-check") {
          const { team } = JSON.parse(raw) as { team: { species: string }[] };
          const strangers = team.filter((p) => p.species === "Pikachu");
          return answer(200, {
            problems: strangers.map((p) => `${p.species} isn't on your roster.`),
            may_tera: [0],
          });
        }
        if (req.url === "/battle-server/practice-stats") {
          practices.push((JSON.parse(raw) as { spectator_view: string }).spectator_view);
          if (practices.length > 1) return answer(500, {});
          return answer(200, shared.examples["finished practice battle"].answer);
        }
        if (req.url === "/battle-server/battles") {
          reports.push(JSON.parse(raw) as Report);
          return answer(201, { battle_id: 1 });
        }
        const { name, code } = JSON.parse(raw) as { name: string; code: string };
        const ok = name === "ash" && code.toUpperCase() === "ABC234";
        res.writeHead(ok ? 200 : 422, { "content-type": "application/json" });
        res.end(JSON.stringify(ok ? { linked: true, coach: "Ash K" } : {}));
      });
      return;
    }
    if (req.url?.startsWith("/battle-server/match?")) {
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ match_id: 1, week_number: 3 }));
      return;
    }
    const name = decodeURIComponent((req.url ?? "").split("/").pop() ?? "");
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ admitted: LINKED.includes(name), pending: name === "ash" }));
  });
  return new Promise((resolve) =>
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({ server, url: `http://127.0.0.1:${port}`, calls, reports, practices });
    }),
  );
}

class Client {
  messages: string[] = [];
  private ws: WebSocket;
  private waiters: (() => void)[] = [];
  closed = false;
  constructor(port: number, forwardedFor = "203.0.113.1") {
    // The header is how Caddy passes on a player's address. Node's WebSocket takes headers as an
    // extra option that the browser type doesn't know.
    const options = { headers: { "X-Forwarded-For": forwardedFor } } as unknown as string[];
    this.ws = new WebSocket(`ws://127.0.0.1:${port}/showdown/websocket`, options);
    this.ws.addEventListener("close", () => (this.closed = true));
    this.ws.addEventListener("message", (e) => {
      this.messages.push(String(e.data));
      for (const w of this.waiters.splice(0)) w();
    });
  }
  async waitFor(pattern: RegExp, timeoutMs = 10_000): Promise<string> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.messages.find((m) => pattern.test(m));
      if (hit) return hit;
      if (Date.now() > deadline) throw new Error(`no ${pattern} in:\n${this.messages.join("\n")}`);
      await new Promise<void>((r) => {
        this.waiters.push(r);
        setTimeout(r, 200);
      });
    }
  }
  /** Logs in the way the official client does after the login server signs an assertion. */
  async login(name: string, usertype: "1" | "2") {
    const challstr = await this.waitFor(/\|challstr\|/);
    const challenge = challstr.split("|challstr|")[1]!.split("|")[1]!;
    const userid = name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const data = `${challenge},${userid},${usertype},${Math.floor(Date.now() / 1000)},localhost`;
    const sig = createSign("RSA-SHA1").update(data).sign(privateKey, "hex");
    this.ws.send(`|/trn ${name},0,${data};${sig}`);
  }
  saw(pattern: RegExp) {
    return this.messages.some((m) => pattern.test(m));
  }
  send(msg: string) {
    this.ws.send(msg);
  }
  close() {
    this.ws.close();
  }
}

describe("overlay end to end (M3)", () => {
  let server: OverlayServer;
  let api: Awaited<ReturnType<typeof fakeApi>>;
  const mainSiteRequests: string[] = [];
  const mainSite = createServer((req, res) => {
    let body = "";
    req.on("data", (d: Buffer) => (body += d.toString()));
    req.on("end", () => {
      mainSiteRequests.push(decodeURIComponent(body || (req.url ?? "")));
      res.end("]{}");
    });
  });

  beforeAll(async () => {
    api = await fakeApi();
    await new Promise<void>((r) => mainSite.listen(0, "127.0.0.1", r));
    const pem = publicKey.export({ type: "spki", format: "pem" }).toString();
    server = await startOverlay(
      await freePort(),
      [
        `exports.loginserverpublickey = ${JSON.stringify(pem)};`,
        `exports.loginserverkeyalgo = 'RSA-SHA1';`,
        `exports.loginserver = 'http://127.0.0.1:${(mainSite.address() as AddressInfo).port}/';`,
        `exports.subprocesses = 0;`,
      ].join("\n"),
      { WCD_API_URL: api.url, WCD_BATTLE_SERVER_KEY: KEY, WCD_LOGIN_SECONDS: "6" },
    );
  }, 90_000);

  afterAll(() => {
    server?.stop();
    api?.server.close();
    mainSite.close();
  });

  it("builds the pinned pokemon-showdown package with our overlay copied in", () => {
    const dir = buildOverlay("");
    expect(existsSync(join(dir, "dist/server/chat-plugins/wcd-roster-login.js"))).toBe(true);
    rmSync(join(dir, ".."), { recursive: true, force: true });
  });

  it("admits a registered name on the roster after asking the API", async () => {
    const c = new Client(server.port);
    await c.login("Misty", "2");
    await c.waitFor(/\|updateuser\|\s?Misty\|1\|/);
    // Still Misty a moment later: the API said yes.
    await new Promise((r) => setTimeout(r, 500));
    expect(c.messages.some((m) => m.includes("|popup|"))).toBe(false);
    expect(api.calls).toContain("/battle-server/admission/misty");
    c.close();
  });

  it("turns a registered name that isn't on the roster back into a guest", async () => {
    const c = new Client(server.port);
    await c.login("Brock", "2");
    await c.waitFor(/\|popup\|"Brock" isn't linked to a coach/);
    await c.waitFor(/\|updateuser\|\s?Guest \d+\|0\|/);
    c.close();
  });

  it("links a name when its logged-in owner types the code from the site", async () => {
    const c = new Client(server.port);
    await c.login("Ash", "2");
    await c.waitFor(/^>leaguelink\n\|init\|chat[^]*To finish linking/);
    expect(c.saw(/Lobby/)).toBe(false); // sees nothing else until it's linked
    c.send("leaguelink|hello?"); // goes nowhere
    c.send("|/leaguelink WRONG1");
    await c.waitFor(/\|popup\|That code didn't work/);
    c.send("leaguelink|abc234"); // just the code, typed in that tab
    await c.waitFor(/\|popup\|Linked to Ash K's league account/);
    await c.waitFor(/\|title\|Lobby/);
    c.close();
  }, 30_000);

  it("turns away an unregistered name", async () => {
    const c = new Client(server.port);
    await c.login("Gary", "1");
    await c.waitFor(/\|popup\|This is the WC Draft League's private battle server/);
    c.close();
  });

  it("shows a guest nothing, then runs what they asked for once they log in", async () => {
    const coach = new Client(server.port);
    await coach.login("Misty", "2");
    await coach.waitFor(/\|init\|chat/);

    const c = new Client(server.port);
    await c.waitFor(/\|challstr\|/);
    c.send("|/autojoin lobby");
    c.send("|/join lobby");
    c.send("|/cmd rooms");
    c.send("|/cmd userdetails misty");
    c.send("|/pm misty, hello");
    coach.send("lobby|for coaches only");
    await coach.waitFor(/for coaches only/);
    await new Promise((r) => setTimeout(r, 700));
    expect(c.saw(/\|init\||queryresponse|for coaches only|misty/i)).toBe(false);
    expect(coach.saw(/hello/)).toBe(false);

    await c.login("Misty", "2");
    await c.waitFor(/\|init\|chat/);
    await c.waitFor(/queryresponse\|rooms/);
    await c.waitFor(/queryresponse\|userdetails/);
    coach.close();
    c.close();
  });

  it("shows nothing to a refused name", async () => {
    const c = new Client(server.port);
    await c.login("Brock", "2");
    c.send("|/autojoin lobby");
    await c.waitFor(/\|popup\|"Brock" isn't linked/);
    await new Promise((r) => setTimeout(r, 300));
    expect(c.saw(/\|init\|/)).toBe(false);
    c.close();
  });

  it("takes a coach who logs out out of every room, then disconnects them", async () => {
    const c = new Client(server.port);
    await c.login("Misty", "2");
    await c.waitFor(/\|init\|chat/);
    c.send("|/logout");
    await c.waitFor(/\|deinit/);
    await c.waitFor(/\|popup\|Disconnected: /, 15_000);
    await vi.waitFor(() => expect(c.closed).toBe(true));
  }, 20_000);

  it("lets two coaches battle, and puts one who reconnects back in the battle", async () => {
    const misty = new Client(server.port);
    const surge = new Client(server.port);
    await misty.login("Misty", "2");
    await surge.login("Surge", "2");
    await misty.waitFor(/\|init\|chat/);
    await surge.waitFor(/\|init\|chat/);
    misty.send("|/challenge surge, gen9randombattle");
    await surge.waitFor(/challenge/i);
    surge.send("|/accept misty");
    const init = await misty.waitFor(/^>battle-.*\n\|init\|battle/);
    await surge.waitFor(/^>battle-.*\n\|init\|battle/);

    surge.close();
    const again = new Client(server.port);
    await again.login("Surge", "2");
    expect((await again.waitFor(/^>battle-.*\n\|init\|battle/)).split("\n")[0]).toBe(
      init.split("\n")[0],
    );
    // Finish it, or Misty is put back in it at her next login too.
    again.send(`${init.slice(1, init.indexOf("\n"))}|/forfeit`);
    await misty.waitFor(/\|win\|Misty/);
    misty.close();
    again.close();
  }, 30_000);

  // ADR 0013.
  it("never learns players' addresses, and sends nothing to the main Showdown site", async () => {
    const misty = new Client(server.port, "203.0.113.71");
    const erika = new Client(server.port, "203.0.113.72");
    await misty.login("Misty", "2");
    await erika.login("Erika", "2");
    await misty.waitFor(/\|updateuser\|\s?Misty\|1\|/);
    await erika.waitFor(/\|updateuser\|\s?Erika\|1\|/);

    const addresses: string[] = [];
    for (const c of [misty, erika]) {
      c.send("|/ip");
      const reply = await c.waitFor(/ IPs?: /);
      addresses.push(/whatismyipaddress\.com\/ip\/([\d.]+)/.exec(reply)![1]!);
    }
    expect(addresses[0]).toMatch(/^10\./);
    expect(addresses[1]).toMatch(/^10\./);
    expect(addresses[0]).not.toBe(addresses[1]); // or one ban would hit everyone

    // Erika challenges: Misty just did in the test above, and Showdown makes her wait 10 seconds.
    erika.send("|/utm null");
    erika.send("|/challenge misty, gen9randombattle");
    await misty.waitFor(/\|\/challenge gen9randombattle/);
    misty.send("|/utm null");
    misty.send("|/accept erika");
    const init = await misty.waitFor(/^>battle-gen9randombattle-\d+\n\|init\|battle/);
    const room = init.slice(1, init.indexOf("\n"));
    misty.send(`${room}|/savereplay`);
    await misty.waitFor(/aren't uploaded to Pokémon Showdown/);
    erika.send(`${room}|/forfeit`);
    await misty.waitFor(/\|win\|Misty/);
    await new Promise((r) => setTimeout(r, 1500)); // requests to the main site are batched
    expect(mainSiteRequests).toEqual([]);
    expect(server.output()).not.toContain("203.0.113.");
    misty.close();
    erika.close();
  }, 40_000);

  it("checks, plays and records a league match", async () => {
    const misty = new Client(server.port);
    const surge = new Client(server.port);
    await misty.login("Misty", "2");
    await surge.login("Surge", "2");
    await misty.waitFor(/\|init\|chat/);
    await surge.waitFor(/\|init\|chat/);

    const pokemon = (species: string, ability: string, move: string) =>
      `|${species}|leftovers|${ability}|${move}|Hardy|252,,,,,||||100|,,,,,Ghost`;
    const blissey = pokemon("blissey", "naturalcure", "protect");
    // Not on the roster: refused.
    surge.send(`|/utm ${pokemon("pikachu", "static", "thunderbolt")}`);
    surge.send("|/challenge misty, gen9wcdraftmatch");
    await surge.waitFor(/\|popup\|.*Pikachu isn't on your roster/);

    surge.send(`|/utm ${pokemon("garchomp", "roughskin", "earthquake")}]${blissey}`);
    surge.send("|/challenge misty, gen9wcdraftmatch");
    await misty.waitFor(/\|\/challenge gen9wcdraftmatch/);
    misty.send(`|/utm ${blissey}`);
    misty.send("|/accept surge");
    const init = await misty.waitFor(/^>battle-gen9wcdraftmatch-\d+\n\|init\|battle/);
    const room = init.slice(1, init.indexOf("\n"));
    await misty.waitFor(/This is your week 3 match/);

    // Surge attacks until Misty's Blissey, which can only Protect, is out.
    surge.send(`${room}|/choose team 12`);
    misty.send(`${room}|/choose team 1`);
    misty.send(`${room}|Misty says something`);
    for (let turn = 1; ; turn++) {
      await surge.waitFor(new RegExp(`\\|turn\\|${turn}\\b|\\|win\\|`));
      if (surge.saw(/\|win\|/)) break;
      surge.send(`${room}|/choose move 1${turn === 1 ? " terastallize" : ""}`);
      misty.send(`${room}|/choose move 1`);
    }
    await misty.waitFor(/\|win\|Surge/);
    await misty.waitFor(/Saved to the league site/);

    expect(api.reports).toHaveLength(1);
    const report = api.reports[0]!;
    const winner = report.p1 === "surge" ? "p1" : "p2";
    const loser = winner === "p1" ? "p2" : "p1";
    expect(report[loser]).toBe("misty");
    expect(report.teams[winner].map((p) => [p.species, p.evs.hp, p.tera_type])).toEqual([
      ["Garchomp", 252, "Ghost"],
      ["Blissey", 252, null], // not a Tera Captain
    ]);
    expect(report.spectator_view).toMatch(/\|-terastallize\|p[12]a: Garchomp\|Ghost/);
    // Exact HP is only in the Full Log. The Spectator View has percentages.
    // Read from Blissey coming in, because a critical hit can knock it out without any HP to show.
    expect(report.full_log).toMatch(/\|switch\|p[12]a: Blissey\|[^\n]*\|714\/714/);
    expect(report.spectator_view).not.toMatch(/\/7\d\d|\|split\|/);

    // The input log alone plays the same battle again.
    const { BattleStream } = createRequire(import.meta.url)(join(server.dir, "dist/sim")) as {
      BattleStream: new () => {
        write: (chunk: string) => Promise<void>;
        battle: { winner: string; log: string[] };
      };
    };
    const again = new BattleStream();
    await again.write(report.input_log);
    expect(again.battle.winner).toBe("Surge");
    const exactHp = (log: string[]) => log.filter((l) => /\|\d+\/714/.test(l));
    expect(exactHp(again.battle.log)).toEqual(exactHp(report.full_log.split("\n")));
    misty.close();
    surge.close();
    // `REPORT_TO=../api/tests/battles/recorded_battle.json` updates the one the API's tests read.
    if (process.env.REPORT_TO) writeFileSync(process.env.REPORT_TO, JSON.stringify(report, null, 1) + "\n");
  }, 60_000);

  it("shows a practice battle's stats to whoever is in it, and keeps them nowhere", async () => {
    const misty = new Client(server.port);
    const surge = new Client(server.port);
    await misty.login("Misty", "2");
    await surge.login("Surge", "2");
    await misty.waitFor(/\|init\|chat/);
    await surge.waitFor(/\|init\|chat/);
    const team = "|blissey|leftovers|naturalcure|protect|Hardy|252,,,,,||||100|";
    const reported = api.reports.length;

    /** Misty forfeits. Returns the room. */
    const practise = async (challenger: Client, accepter: Client, names: [string, string]) => {
      const before = misty.messages.length;
      for (const c of [challenger, accepter]) c.send(`|/utm ${team}`);
      // Showdown makes people wait 10 seconds between challenges, and the test above just sent one.
      await vi.waitFor(
        () => {
          challenger.send(`|/challenge ${names[1]}, gen9draft`);
          expect(accepter.saw(/\|\/challenge gen9draft/)).toBe(true);
        },
        { timeout: 15_000, interval: 1000 },
      );
      accepter.send(`|/accept ${names[0]}`);
      const started = /^>(battle-gen9draft-\d+)\n\|init\|battle/;
      await vi.waitFor(
        () => expect(misty.messages.slice(before).some((m) => started.test(m))).toBe(true),
        10_000,
      );
      const init = misty.messages.slice(before).find((m) => started.test(m))!;
      const room = started.exec(init)![1]!;
      misty.send(`${room}|/forfeit`);
      return room;
    };

    const room = await practise(surge, misty, ["surge", "misty"]);
    const stats = new RegExp(`^>${room}\\n\\|raw\\|.*Practice stats: .* beat .* by 1`);
    for (const c of [misty, surge]) {
      const shown = await c.waitFor(stats);
      expect(shown).toContain("<td>Mon 1 (fainted)</td><td>0</td><td>0%</td><td>100%</td>");
      const end = c.messages.findIndex((m) => m.startsWith(`>${room}\n`) && m.includes("|win|Surge"));
      expect(end).toBeGreaterThan(-1);
      expect(c.messages.indexOf(shown)).toBeGreaterThan(end);
    }
    expect(api.practices[0]).toMatch(/\|win\|Surge/);
    expect(api.reports).toHaveLength(reported); // it's nobody's Match

    // Surge closes the battle and opens it again: the battle is there, the stats aren't.
    surge.send(`|/leave ${room}`);
    await surge.waitFor(new RegExp(`^>${room}\\n\\|deinit`));
    const before = surge.messages.length;
    surge.send(`|/join ${room}`);
    await vi.waitFor(
      () => expect(surge.messages.slice(before).join("\n")).toContain("|win|Surge"),
      10_000,
    );
    expect(surge.messages.slice(before).join("\n")).not.toContain("Practice stats");

    // The second time, the stand-in API is broken.
    await practise(misty, surge, ["misty", "surge"]);
    await misty.waitFor(/\|raw\|The league site didn&apos;t answer, so there are no stats/);
    misty.close();
    surge.close();
  }, 60_000);
});
