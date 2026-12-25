import { createRequire } from "node:module";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Finished Battles on their way to the API. end-to-end.test.ts plays a real one.
const require = createRequire(import.meta.url);
interface Report {
  room_id: string;
  ended_at: string;
}
const plugin = require("../chat-plugins/wcd-league-battles.js") as {
  Refused: new (status: number, detail?: object) => Error;
  apiClient: (opts: object) => { report: (battle: object) => Promise<unknown> };
  createQueue: (opts: object) => {
    add: (report: Report) => string;
    deliver: (file: string) => Promise<string>;
    retry: () => Promise<void>;
  };
};

let dir: string;
beforeEach(() => (dir = mkdtempSync(join(tmpdir(), "wcd-battles-"))));
afterEach(() => rmSync(dir, { recursive: true, force: true }));

const battle = (n: number): Report => ({
  room_id: `battle-gen9wcdraftmatch-${n}`,
  ended_at: new Date(1_800_000_000_000 + n).toISOString(),
});
const queue = (send: (report: Report) => Promise<unknown>, now?: () => number) =>
  plugin.createQueue({ dir, send, log: () => {}, ...(now && { now }) });

describe("finished battles waiting for the API", () => {
  it("are deleted once the API has them", async () => {
    const send = vi.fn(() => Promise.resolve({ battle_id: 1 }));
    const q = queue(send);
    expect(await q.deliver(q.add(battle(1)))).toBe("saved");
    expect(send).toHaveBeenCalledWith(battle(1));
    expect(readdirSync(dir)).toEqual([]);
  });

  it("are kept while the API is away, and sent in order when it's back", async () => {
    const away = queue(() => Promise.reject(new Error("ECONNREFUSED")));
    expect(await away.deliver(away.add(battle(2)))).toBe("waiting");
    away.add(battle(1));
    await away.retry();
    expect(readdirSync(dir)).toHaveLength(2);

    const sent: string[] = [];
    // A new queue on the same folder, as after a restart.
    await queue((r) => Promise.resolve(sent.push(r.room_id))).retry();
    expect(sent).toEqual([battle(1).room_id, battle(2).room_id]);
    expect(readdirSync(dir)).toEqual([]);
  });

  it("are dropped if they weren't a match", async () => {
    const q = queue(() =>
      Promise.reject(new plugin.Refused(409, { code: "not-a-match", message: "No match left." })),
    );
    expect(await q.deliver(q.add(battle(1)))).toBe("No match left.");
    expect(readdirSync(dir)).toEqual([]);
  });

  it("are set aside for two weeks if the API can't read them, and don't block the rest", async () => {
    let refuse = true;
    let time = Date.parse(battle(1).ended_at);
    const send = vi.fn(() =>
      refuse ? Promise.reject(new plugin.Refused(422)) : Promise.resolve({}),
    );
    const q = queue(send, () => time);
    await q.deliver(q.add(battle(1)));
    refuse = false;
    q.add(battle(2));
    await q.retry();
    expect(readdirSync(dir)).toEqual([`${time}-battle-gen9wcdraftmatch-1.json.refused`]);
    time += 15 * 24 * 60 * 60 * 1000;
    await q.retry();
    expect(readdirSync(dir)).toEqual([]);
  });

  it("ignores a file that was only half written", async () => {
    writeFileSync(join(dir, "1-battle.json.part"), "{");
    const send = vi.fn();
    await queue(send).retry();
    expect(send).not.toHaveBeenCalled();
  });

  it("tells a refusal from an API that's away or has the wrong key", async () => {
    const answers = (status: number, body: string) => {
      const fetchImpl = () => Promise.resolve(new Response(body, { status }));
      return plugin.apiClient({ apiUrl: "http://api", key: "k", fetchImpl }).report({});
    };
    const detail = JSON.stringify({ detail: { code: "not-a-match", message: "No match left." } });
    await expect(answers(409, detail)).rejects.toThrow(plugin.Refused);
    await expect(answers(409, detail)).rejects.toThrow("No match left.");
    await expect(answers(422, '{"detail":[{"loc":[]}]}')).rejects.toThrow(plugin.Refused);
    for (const status of [401, 500, 502]) {
      await expect(answers(status, "<html>")).rejects.not.toThrow(plugin.Refused);
    }
  });
});
