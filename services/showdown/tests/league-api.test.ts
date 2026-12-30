import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import shared from "../../../shared/battle-server-api.json";

// The one link to the API. The API's tests check that it really gives the answers in `shared`.
const require = createRequire(import.meta.url);
interface LeagueApi {
  checkAdmission: (userid: string) => Promise<string>;
  confirmLink: (userid: string, code: string) => Promise<string | null>;
  checkTeam: (name: string, team: object[]) => Promise<object>;
  startMatch: (p1: object, p2: object) => Promise<object>;
  report: (battle: object) => Promise<object>;
  reportScrimmage: (battle: object) => Promise<object>;
}
const { leagueApi, Refused } = require("../chat-plugins/wcd-league-api.js") as {
  leagueApi: (opts: { apiUrl: string; key?: string; fetchImpl: unknown }) => LeagueApi;
  Refused: new (status: number, detail?: object) => Error;
};

const { createRosterGate, messages } = require("../chat-plugins/wcd-roster-login.js") as {
  createRosterGate: (opts: object) => {
    loginfilter: (user: object, oldUser: null, usertype: string) => Promise<void>;
  };
  messages: { unavailable: string };
};
const { createQueue } = require("../chat-plugins/wcd-league-battles.js") as {
  createQueue: (opts: object) => {
    add: (report: object) => string;
    deliver: (file: string) => Promise<string>;
  };
};

const { examples } = shared;
type Name = keyof typeof examples;

/** An API that gives one example's answer, and only to that example's request. */
function answering(name: Name, body?: object): LeagueApi {
  const example = examples[name];
  const request: { method: string; path: string; body?: object } = example.request;
  return leagueApi({
    apiUrl: "http://api:8000/",
    key: "k",
    fetchImpl: (url: string, init: RequestInit) => {
      expect(url).toBe(`http://api:8000/battle-server${request.path}`);
      expect(init.method).toBe(request.method);
      expect(new Headers(init.headers).get("X-WCD-Battle-Server-Key")).toBe("k");
      const sent = body ?? request.body;
      if (sent) {
        expect(new Headers(init.headers).get("Content-Type")).toBe("application/json");
        expect(JSON.parse(init.body as string)).toEqual(sent);
      }
      return Promise.resolve(new Response(JSON.stringify(example.answer), { status: example.status }));
    },
  });
}

const failing = (status: number, body: string) =>
  leagueApi({
    apiUrl: "http://api",
    key: "k",
    fetchImpl: () => Promise.resolve(new Response(body, { status })),
  });

const failure = (call: Promise<unknown>) =>
  call.then(
    () => expect.fail("it answered"),
    (err: Error & { code?: string }) => err,
  );

describe("the link to the league API", () => {
  it("asks whether a name may log in", async () => {
    const ask = (name: Name, userid: string) => answering(name).checkAdmission(userid);
    expect(await ask("admitted", "mistyw")).toBe("admitted");
    expect(await ask("waiting for its link code", "mistywaterflower")).toBe("pending");
    expect(await ask("not linked to a Coach", "brock")).toBe("refused");
  });

  it("confirms a link code, and answers nobody for a wrong one", async () => {
    const link = (name: Name, code: string) => answering(name).confirmLink("mistywaterflower", code);
    expect(await link("right link code", "ABC234")).toBe("misty");
    expect(await link("wrong link code", "WRONG1")).toBeNull();
  });

  it("asks whether a team may play", async () => {
    for (const name of ["team that may play", "team that may not play"] as const) {
      const { request, answer } = examples[name];
      const { body } = request;
      expect(await answering(name).checkTeam(body.name, body.team)).toEqual(answer);
    }
  });

  it("asks which match this is", async () => {
    const start = (name: "match to play" | "match nobody pressed play for") => {
      const { p1, p2 } = examples[name].request.body;
      return answering(name).startMatch(p1, p2);
    };
    expect(await start("match to play")).toEqual(examples["match to play"].answer);
    const err = await failure(start("match nobody pressed play for"));
    expect(err).toBeInstanceOf(Refused);
    expect(err.message).toBe(examples["match nobody pressed play for"].answer.detail.message);
  });

  it("sends a finished battle", async () => {
    const battle = { room_id: "battle-1" };
    expect(await answering("finished battle", battle).report(battle)).toEqual({ battle_id: 1 });
    const err = await failure(
      answering("finished battle between two others", battle).report(battle),
    );
    expect(err).toBeInstanceOf(Refused);
    expect(err.code).toBe("not-your-match");
  });

  it("sends a finished scrimmage", async () => {
    const { request, answer } = examples["finished scrimmage"];
    const api = answering("finished scrimmage");
    expect(await api.reportScrimmage(request.body)).toEqual(answer);
  });

  it("tells a refusal from an API that's away or has the wrong key", async () => {
    const unreadable = await failure(failing(422, '{"detail":[{"loc":[]}]}').report({}));
    expect(unreadable).toBeInstanceOf(Refused);
    for (const status of [401, 500, 502]) {
      for (const call of [
        failing(status, "<html>").report({}),
        failing(status, "<html>").checkAdmission("misty"),
        failing(status, "<html>").confirmLink("misty", "ABC234"),
      ]) {
        const err = await failure(call);
        expect(err).not.toBeInstanceOf(Refused);
        expect(err.message).toContain(String(status));
      }
    }
  });

  it("asks nothing without a key", async () => {
    const fetchImpl = () => expect.fail("it asked");
    const err = await failure(leagueApi({ apiUrl: "http://api", key: "", fetchImpl }).checkAdmission("misty"));
    expect(err.message).toContain("WCD_BATTLE_SERVER_KEY");
  });

  // Waits out the real 10 seconds, all at once, while end-to-end.test.ts is still running.
  it("gives up on an API that hangs after 10 seconds: no login, and the battle is kept", async () => {
    // Takes every request. Starts an answer to a link code, and never says anything to the rest.
    const server = createServer((req, res) => {
      if (req.url?.endsWith("/showdown-link")) res.writeHead(200).write('{"linked": ');
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const { port } = server.address() as AddressInfo;
    const api = leagueApi({ apiUrl: `http://127.0.0.1:${port}`, key: "k", fetchImpl: fetch });
    const dir = mkdtempSync(join(tmpdir(), "wcd-hang-"));
    const log = () => {};
    const seconds = async (call: Promise<unknown>) => {
      const start = performance.now();
      await call;
      return (performance.now() - start) / 1000;
    };
    try {
      const popups: string[] = [];
      const user = {
        id: "misty",
        name: "Misty",
        named: true,
        popup: (text: string) => popups.push(text),
        resetName() {
          this.named = false;
        },
      };
      const gate = createRosterGate({ ...api, defer: (fn: () => void) => fn(), log });
      const queue = createQueue({ dir, send: api.report, log });
      const file = queue.add({ room_id: "battle-1", ended_at: "2027-01-04T18:30:00Z" });

      const login = gate.loginfilter(user, null, "2");
      const delivery = queue.deliver(file);
      const halfAnswered = failure(api.confirmLink("misty", "ABC234"));
      for (const waited of await Promise.all([login, delivery, halfAnswered].map(seconds))) {
        expect(waited).toBeGreaterThan(9.5);
        expect(waited).toBeLessThan(15);
      }

      expect(user.named).toBe(false);
      expect(popups).toEqual([messages.unavailable]);
      expect(await delivery).toBe("waiting"); // it's sent again a minute later
      expect(readdirSync(dir)).toEqual([file]);
      const err = await halfAnswered;
      expect(err.name).toBe("TimeoutError");
      expect(err).not.toBeInstanceOf(Refused);
    } finally {
      server.closeAllConnections();
      server.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 20_000);
});
