import { createRequire } from "node:module";
import { afterEach, expect, it, vi } from "vitest";

// Which battles the site hears about as scrimmages. end-to-end.test.ts plays a real one.
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it.each([
  ["gen9wcdraftscrimmage", 1],
  ["gen9draft", 1],
  ["gen9draft@@@Sleep Clause Mod", 1],
  ["gen9wcdraftmatch", 0],
  ["gen9randombattle", 0],
])("%s is sent %i times", async (format, times) => {
  const fetched = vi.fn(async () => Response.json({ saved: false }));
  vi.stubEnv("WCD_BATTLE_SERVER_KEY", "k");
  vi.stubGlobal("fetch", fetched);
  const require = createRequire(import.meta.url);
  const plugin = require.resolve("../chat-plugins/wcd-scrimmage-stats.js");
  delete require.cache[plugin]; // it reads its settings as it loads
  const { handlers } = require(plugin) as {
    handlers: { onBattleEnd: (battle: object, winner: string, players: string[]) => Promise<void> };
  };
  await handlers.onBattleEnd({ format, room: { getLog: () => "|win|Surge" } }, "surge", ["misty", "surge"]);
  expect(fetched).toHaveBeenCalledTimes(times);
});
