import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

// M3 Battle server. ADR 0007: only usernames on a league Roster may log in.
// Seam: the plugin's exports, with Showdown's user and room objects faked.
const require = createRequire(import.meta.url);
const plugin = require("../chat-plugins/wcd-roster-login.js") as {
  createRosterGate: (opts: {
    checkAdmission: (userid: string) => Promise<string>;
    confirmLink?: (userid: string, code: string) => Promise<string | null>;
    defer?: (fn: () => void) => void;
    log?: (msg: string) => void;
    onAdmit?: (user: FakeUser) => void;
    onHold?: (user: FakeUser) => void;
  }) => {
    isAdmitted: (user: FakeUser) => boolean;
    isPending: (user: FakeUser) => boolean;
    loginfilter: (user: FakeUser, oldUser: null, usertype: string) => Promise<void> | undefined;
    handlers: { onDisconnect: (user: FakeUser) => void };
    commands: { leaguelink: (target: string, room: null, user: FakeUser) => Promise<void> };
  };
  apiClient: (opts: { apiUrl: string; key?: string; fetchImpl: typeof fetch }) => {
    checkAdmission: (userid: string) => Promise<string>;
    confirmLink: (userid: string, code: string) => Promise<string | null>;
  };
  messages: Record<string, unknown>;
  LOGIN_MS: number;
  LINK_MS: number;
  createHold: (opts: object) => { install: () => void; sweep: () => void };
};

class FakeUser {
  popups: string[] = [];
  sent: string[] = [];
  named = true;
  registered = true;
  constructor(
    public id: string,
    public name = id,
  ) {}
  popup(msg: string) {
    this.popups.push(msg);
  }
  send(msg: string) {
    this.sent.push(msg);
  }
  resetName() {
    this.named = false;
    this.id = "guest1";
    this.name = "Guest 1";
  }
}

const REGISTERED = "2";

// `roster`: linked names. `codes`: link requests waiting for their owner, name -> code.
function gate(roster: string[] | Error, codes: Record<string, string> = {}) {
  const checkAdmission = vi.fn((userid: string) =>
    roster instanceof Error
      ? Promise.reject(roster)
      : Promise.resolve(roster.includes(userid) ? "admitted" : codes[userid] ? "pending" : "refused"),
  );
  const confirmLink = vi.fn((userid: string, code: string) =>
    Promise.resolve(codes[userid] === code ? "Misty" : null),
  );
  const onAdmit = vi.fn();
  const onHold = vi.fn();
  const g = plugin.createRosterGate({ checkAdmission, confirmLink, defer: (fn) => fn(), log: () => {}, onAdmit, onHold });
  return { ...g, checkAdmission, confirmLink, onAdmit, onHold };
}

describe("login filter plugin (M3)", () => {
  it("admits a Showdown username on the league roster", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("misty", "Misty");
    await g.loginfilter(user, null, REGISTERED);
    expect(user.id).toBe("misty");
    expect(user.popups).toEqual([]);
    expect(g.isAdmitted(user)).toBe(true);
    expect(g.onAdmit).toHaveBeenCalledWith(user);
  });

  it("turns away a username that isn't on the roster", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("brock", "Brock");
    await g.loginfilter(user, null, REGISTERED);
    expect(user.name).toBe("Guest 1");
    expect(user.popups[0]).toContain('"Brock" isn\'t linked to a coach');
  });

  it("asks the API for the roster at login, so free-agent trades apply at once", async () => {
    const roster = ["misty"];
    const g = gate(roster);
    await g.loginfilter(new FakeUser("brock"), null, REGISTERED);
    roster.push("brock"); // the API's answer changes, e.g. Brock links his name
    const again = new FakeUser("brock");
    await g.loginfilter(again, null, REGISTERED);
    expect(again.id).toBe("brock");
    expect(g.checkAdmission).toHaveBeenCalledTimes(2);
  });

  it("turns away an unregistered name without asking the API", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, "1");
    expect(user.name).toBe("Guest 1");
    expect(g.checkAdmission).not.toHaveBeenCalled();
  });

  it("fails closed when the API doesn't answer", async () => {
    const g = gate(new Error("connect ECONNREFUSED"));
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, REGISTERED);
    expect(user.name).toBe("Guest 1");
    expect(user.popups[0]).toContain("didn't answer");
  });

  it("doesn't reset a user who already changed name before the answer came", async () => {
    const g = gate([]);
    const user = new FakeUser("brock");
    const pending = g.loginfilter(user, null, REGISTERED);
    user.id = "misty";
    await pending;
    expect(user.popups).toEqual([]);
  });

  it("stops trusting a user who changes name, logs out or disconnects", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, REGISTERED);
    user.id = "brock";
    expect(g.isAdmitted(user)).toBe(false);
    user.id = "misty";
    expect(g.isAdmitted(user)).toBe(true);
    g.handlers.onDisconnect(user);
    expect(g.isAdmitted(user)).toBe(false);
  });

  it("keeps a coach who is already in when a second tab logs in during an API hiccup", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, REGISTERED);
    g.checkAdmission.mockRejectedValueOnce(new Error("timeout"));
    await g.loginfilter(user, null, REGISTERED);
    expect(g.isAdmitted(user)).toBe(true);
    expect(user.popups).toEqual([]);
  });
});

describe("disconnecting whoever doesn't log in (ADR 0012)", () => {
  function sweeper() {
    let time = 0;
    const user = { admitted: false, pending: false };
    const connection = { user, popup: vi.fn(), destroy: vi.fn() };
    class User {}
    const { sweep } = plugin.createHold({
      Users: { User, connections: new Map([["1", connection]]) },
      Rooms: {},
      Chat: {},
      isAdmitted: (u: typeof user) => u.admitted,
      isPending: (u: typeof user) => u.pending,
      now: () => time,
    });
    sweep();
    const after = (ms: number) => {
      time += ms;
      sweep();
      return connection.destroy.mock.calls.length > 0;
    };
    return { user, connection, after };
  }

  it("gives a guest a short time, then says why and disconnects", () => {
    const { connection, after } = sweeper();
    expect(after(plugin.LOGIN_MS - 1)).toBe(false);
    expect(after(1)).toBe(true);
    expect(connection.popup).toHaveBeenCalledWith(plugin.messages.timedOut);
  });

  it("gives a name waiting for its link code longer", () => {
    const { user, after } = sweeper();
    user.pending = true;
    expect(after(plugin.LINK_MS - 1)).toBe(false);
    expect(after(1)).toBe(true);
  });

  it("leaves admitted coaches alone, and starts the clock when they log out", () => {
    const { user, after } = sweeper();
    user.admitted = true;
    expect(after(plugin.LINK_MS * 10)).toBe(false);
    user.admitted = false;
    expect(after(0)).toBe(false);
    expect(after(plugin.LOGIN_MS)).toBe(true);
  });
});

describe("linking a Showdown name with a code (ADR 0010)", () => {
  it("lets a name with a link request stay logged in, held, and asks for the code", async () => {
    const g = gate([], { misty: "ABC234" });
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, REGISTERED);
    expect(user.id).toBe("misty");
    expect(user.sent[0]).toMatch(/\|init\|chat\n.*\n\|raw\|To finish linking/);
    expect(g.isPending(user)).toBe(true);
    expect(g.isAdmitted(user)).toBe(false);
    expect(g.onAdmit).not.toHaveBeenCalled();
  });

  it("admits the name once its owner types the right code", async () => {
    const g = gate([], { misty: "ABC234" });
    const user = new FakeUser("misty");
    await g.loginfilter(user, null, REGISTERED);
    await g.commands.leaguelink(" ABC234 ", null, user);
    expect(user.sent.at(-1)).toBe(">leaguelink\n|deinit");
    expect(g.confirmLink).toHaveBeenCalledWith("misty", "ABC234");
    expect(user.popups.at(-1)).toContain("Linked to Misty");
    expect(g.isAdmitted(user)).toBe(true);
  });

  it("refuses a wrong code, and a guest or unregistered user", async () => {
    const g = gate([], { misty: "ABC234" });
    const user = new FakeUser("misty");
    await g.commands.leaguelink("WRONG1", null, user);
    expect(user.popups.at(-1)).toContain("didn't work");
    const guest = new FakeUser("guest3");
    guest.named = false;
    await g.commands.leaguelink("ABC234", null, guest);
    expect(guest.popups.at(-1)).toContain("Log in");
    expect(g.onAdmit).not.toHaveBeenCalled();
  });
});

describe("API client", () => {
  it("sends the shared key and reads the answer", async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ admitted: true, pending: false }))),
    ) as unknown as typeof fetch;
    const check = plugin.apiClient({ apiUrl: "http://api:8000/", key: "k", fetchImpl }).checkAdmission;
    await expect(check("misty")).resolves.toBe("admitted");
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://api:8000/battle-server/admission/misty");
    expect(init.headers).toEqual({ "X-WCD-Battle-Server-Key": "k" });
  });

  it("reads a pending link and a confirmation", async () => {
    const answers = [
      new Response(JSON.stringify({ admitted: false, pending: true })),
      new Response(JSON.stringify({ linked: true, coach: "Misty" })),
      new Response("{}", { status: 422 }),
    ];
    const fetchImpl = (() => Promise.resolve(answers.shift()!)) as unknown as typeof fetch;
    const api = plugin.apiClient({ apiUrl: "http://api:8000", key: "k", fetchImpl });
    await expect(api.checkAdmission("misty")).resolves.toBe("pending");
    await expect(api.confirmLink("misty", "ABC234")).resolves.toBe("Misty");
    await expect(api.confirmLink("misty", "WRONG1")).resolves.toBeNull();
  });

  it("refuses to check without a key, and treats errors as failures", async () => {
    const ok = (() => Promise.resolve(new Response("{}"))) as unknown as typeof fetch;
    await expect(plugin.apiClient({ apiUrl: "x", fetchImpl: ok }).checkAdmission("misty")).rejects.toThrow();
    const err = (() =>
      Promise.resolve(new Response("no", { status: 401 }))) as unknown as typeof fetch;
    await expect(
      plugin.apiClient({ apiUrl: "x", key: "k", fetchImpl: err }).checkAdmission("misty"),
    ).rejects.toThrow("401");
  });
});
