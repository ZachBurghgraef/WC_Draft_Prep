// Runs the real pinned Showdown with our overlay until it's told to stop, for the site's browser
// tests (apps/web/playwright.config.ts). Nobody can log in through the main Showdown login server
// here: names are signed with a key made for this run, and the tests read it from LOGIN_KEY_FILE.
import { generateKeyPairSync } from "node:crypto";
import { writeFileSync } from "node:fs";
import { startOverlay } from "./overlay.ts";

const { PORT, LOGIN_KEY_FILE, WCD_API_URL, WCD_BATTLE_SERVER_KEY } = process.env;
if (!PORT || !LOGIN_KEY_FILE || !WCD_API_URL || !WCD_BATTLE_SERVER_KEY) {
  throw new Error("Set PORT, LOGIN_KEY_FILE, WCD_API_URL and WCD_BATTLE_SERVER_KEY.");
}

const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
writeFileSync(LOGIN_KEY_FILE, privateKey.export({ type: "pkcs8", format: "pem" }), { mode: 0o600 });

const server = await startOverlay(
  Number(PORT),
  [
    `exports.loginserverpublickey = ${JSON.stringify(publicKey.export({ type: "spki", format: "pem" }))};`,
    `exports.loginserverkeyalgo = 'RSA-SHA1';`,
    `exports.subprocesses = 0;`,
    `exports.nothrottle = true;`, // scripted players answer faster than people
  ].join("\n"),
  { WCD_API_URL, WCD_BATTLE_SERVER_KEY },
);

for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    server.stop();
    process.exit(0);
  });
}
setInterval(() => {}, 60_000);
