import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import shared from "../../../shared/battle-server-api.json";

// The one link to the API. The API's tests check that it really gives the answers in `shared`.
const require = createRequire(import.meta.url);
interface LeagueApi {
  checkAdmission: (userid: string) => Promise<string>;
  confirmLink: (userid: string, code: string) => Promise<string | null>;
  checkTeam: (name: string, team: object[]) => Promise<object>;
  nextMatch: (p1: string, p2: string) => Promise<object>;
  report: (battle: object) => Promise<object>;
  practiceStats: (spectatorView: string) => Promise<object>;
}
const { leagueApi, Refused } = require("../chat-plugins/wcd-league-api.js") as {
  leagueApi: (opts: { apiUrl: string; key?: string; fetchImpl: unknown }) => LeagueApi;
  Refused: new (status: number, detail?: object) => Error;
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
    const found = await answering("match to play").nextMatch("zachattack", "mistyw");
    expect(found).toEqual({ match_id: 1, week_number: 1 });
    const err = await failure(answering("no match to play").nextMatch("mistyw", "brock"));
    expect(err).toBeInstanceOf(Refused);
    expect(err.message).toBe(examples["no match to play"].answer.detail.message);
  });

  it("sends a finished battle", async () => {
    const battle = { room_id: "battle-1" };
    expect(await answering("finished battle", battle).report(battle)).toEqual({ battle_id: 1 });
    const err = await failure(
      answering("finished battle that wasn't a match", battle).report(battle),
    );
    expect(err).toBeInstanceOf(Refused);
    expect(err.code).toBe("not-a-match"); // the queue deletes the battle on this code
  });

  it("asks for a practice battle's stats", async () => {
    const { request, answer } = examples["finished practice battle"];
    const api = answering("finished practice battle");
    expect(await api.practiceStats(request.body.spectator_view)).toEqual(answer);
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
});
