import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, type Page } from "@playwright/test";

// Ports, settings and helpers shared by playwright.config.ts and the tests.
const sitePort = Number(process.env.PORT ?? 3100);
const apiPort = 8100;
const discordPort = 8099;
const showdownPort = 8157;
const database = join(tmpdir(), "wcd-e2e.sqlite3");

export const E2E = {
  sitePort,
  apiPort,
  discordPort,
  showdownPort,
  database,
  loginKey: join(tmpdir(), "wcd-e2e-login-key.pem"), // signs Showdown names, made for each run
  siteUrl: `http://localhost:${sitePort}`,
  apiUrl: `http://localhost:${apiPort}`,
  discordUrl: `http://localhost:${discordPort}`,
  adminState: join(__dirname, ".auth/admin.json"),
  apiEnv: {
    WCD_DATABASE_URL: `sqlite:///${database}`,
    WCD_SITE_URL: `http://localhost:${sitePort}`,
    DISCORD_CLIENT_ID: "e2e-client",
    DISCORD_CLIENT_SECRET: "e2e-secret",
    DISCORD_API_URL: `http://localhost:${discordPort}/api`,
    WCD_ID_KEY: "e2e-id-key",
    WCD_BATTLE_SERVER_KEY: "e2e-battle-server-key",
    WCD_SHOWDOWN_CLIENT_URL: `http://localhost:${discordPort}/health`, // stands in for the client
  },
  webEnv: {
    WCD_API_URL: `http://localhost:${apiPort}`,
    DISCORD_CLIENT_ID: "e2e-client",
    DISCORD_AUTHORIZE_URL: `http://localhost:${discordPort}/oauth2/authorize`,
  },
};

/** Runs one of the API's command-line modules against the e2e database and returns its output. */
export function runApiModule(module: string, ...args: string[]): string {
  return execFileSync("uv", ["run", "python", "-m", module, ...args], {
    cwd: join(__dirname, "../../../services/api"),
    env: { ...process.env, ...E2E.apiEnv },
    encoding: "utf8",
  });
}

/** Runs the admin CLI against the e2e database and returns the invite link it prints. */
export function createLeague(name: string): string {
  const out = runApiModule("wcd_api.access.cli", "create-league", name);
  const link = out.split("\n").find((l) => l.includes("/invite/"));
  if (!link) throw new Error(`no invite link in:\n${out}`);
  return link.trim();
}

/** Clicks "Sign in with Discord" and signs in on the stand-in as `username`. */
export async function signInWithDiscord(page: Page, username: string) {
  await page.getByRole("link", { name: "Sign in with Discord" }).click();
  await expect(page.getByRole("heading", { name: "Fake Discord" })).toBeVisible();
  await page.getByLabel("Discord username").fill(username);
  await page.getByRole("button", { name: "Authorize" }).click();
}

/** Fills an empty Schedule with a round robin. On a slow machine the date can be typed before the
 * page is ready to hear it, and is then ignored, so this types it until the page has it. */
export async function startFromRoundRobin(page: Page, firstDay: string) {
  const start = page.getByRole("button", { name: "Start from a round robin" });
  await expect(async () => {
    await page.getByLabel("First day of week 1").fill("");
    await page.getByLabel("First day of week 1").fill(firstDay);
    await expect(start).toBeEnabled({ timeout: 500 });
  }).toPass();
  await start.click();
}

/** Presses "Play this match" on the open match page, which opens Showdown's client in a new tab.
 * On a slow machine the press is sometimes lost while the page is still settling, so this presses
 * again if no tab opens. Pressing twice changes nothing. */
export async function pressPlay(page: Page) {
  // The network the Coach is on, which the site's host passes along.
  await page.context().setExtraHTTPHeaders({ "X-WCD-Client-IP": "8.8.8.8" });
  await expect(async () => {
    const opened = page.waitForEvent("popup", { timeout: 5000 });
    await page.getByRole("link", { name: "Play this match" }).click();
    const client = await opened;
    await expect(client).toHaveURL(E2E.apiEnv.WCD_SHOWDOWN_CLIENT_URL);
    await client.close();
  }).toPass();
}
