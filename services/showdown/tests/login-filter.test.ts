import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";

// M3 Battle server. ADR 0007: only usernames on a league Roster may log in.
// Seam: the plugin's exports, with Showdown's user and room objects faked.
const require = createRequire(import.meta.url);
const plugin = require("../chat-plugins/wcd-roster-login.js") as {
  createRosterGate: (opts: {
    checkAdmission: (userid: string) => Promise<boolean>;
    defer?: (fn: () => void) => void;
    log?: (msg: string) => void;
  }) => {
    admitted: Set<string>;
    loginfilter: (user: FakeUser, oldUser: null, usertype: string) => Promise<void> | undefined;
    handlers: { onBeforeRoomJoin: (room: { battle: object | null }, user: FakeUser) => void };
  };
  apiAdmission: (opts: {
    apiUrl: string;
    key?: string;
    fetchImpl: typeof fetch;
  }) => (userid: string) => Promise<boolean>;
  messages: Record<string, unknown>;
};

class FakeUser {
  popups: string[] = [];
  left: object[] = [];
  constructor(
    public id: string,
    public name = id,
  ) {}
  popup(msg: string) {
    this.popups.push(msg);
  }
  resetName() {
    this.id = "guest1";
    this.name = "Guest 1";
  }
  leaveRoom(room: object) {
    this.left.push(room);
  }
}

const REGISTERED = "2";

function gate(roster: string[] | Error) {
  const checkAdmission = vi.fn((userid: string) =>
    roster instanceof Error ? Promise.reject(roster) : Promise.resolve(roster.includes(userid)),
  );
  const g = plugin.createRosterGate({ checkAdmission, defer: (fn) => fn(), log: () => {} });
  return { ...g, checkAdmission };
}

describe("login filter plugin (M3)", () => {
  it("admits a Showdown username on the league roster", async () => {
    const g = gate(["misty"]);
    const user = new FakeUser("misty", "Misty");
    await g.loginfilter(user, null, REGISTERED);
    expect(user.id).toBe("misty");
    expect(user.popups).toEqual([]);
    expect(g.admitted.has("misty")).toBe(true);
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

  it("keeps guests and refused users out of battle rooms, not other rooms", async () => {
    const g = gate(["misty"]);
    const battle = { battle: {} };
    const lobby = { battle: null };
    const guest = new FakeUser("guest7");
    g.handlers.onBeforeRoomJoin(battle, guest);
    g.handlers.onBeforeRoomJoin(lobby, guest);
    expect(guest.left).toEqual([battle]);

    const misty = new FakeUser("misty");
    await g.loginfilter(misty, null, REGISTERED);
    g.handlers.onBeforeRoomJoin(battle, misty);
    expect(misty.left).toEqual([]);
  });
});

describe("API admission check", () => {
  it("sends the shared key and reads the answer", async () => {
    const fetchImpl = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ admitted: true }))),
    ) as unknown as typeof fetch;
    const check = plugin.apiAdmission({ apiUrl: "http://api:8000/", key: "k", fetchImpl });
    await expect(check("misty")).resolves.toBe(true);
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("http://api:8000/battle-server/admission/misty");
    expect(init.headers).toEqual({ "X-WCD-Battle-Server-Key": "k" });
  });

  it("refuses to check without a key, and treats errors as failures", async () => {
    const ok = (() => Promise.resolve(new Response("{}"))) as unknown as typeof fetch;
    await expect(plugin.apiAdmission({ apiUrl: "x", fetchImpl: ok })("misty")).rejects.toThrow();
    const err = (() =>
      Promise.resolve(new Response("no", { status: 401 }))) as unknown as typeof fetch;
    await expect(
      plugin.apiAdmission({ apiUrl: "x", key: "k", fetchImpl: err })("misty"),
    ).rejects.toThrow("401");
  });
});
