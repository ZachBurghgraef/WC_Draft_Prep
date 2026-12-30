import { defineConfig, devices } from "@playwright/test";
import { E2E } from "./e2e/stack";

// End-to-end tests run against a production build (`npm run build` first), with the API and the
// Discord stand-in (services/api, needs uv) started alongside on a throwaway database, and the real
// Battle Server (services/showdown, needs npm ci).
// Set PLAYWRIGHT_CHROMIUM_PATH to use a Chromium that is already installed.
const chromium = {
  ...devices["Desktop Chrome"],
  launchOptions: {
    // Keeps the sandboxed replay iframe in the page's process; Playwright can't stub requests
    // or scale screenshots in it otherwise.
    args: ["--disable-features=IsolateSandboxedIframes"],
    ...(process.env.PLAYWRIGHT_CHROMIUM_PATH && {
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH,
    }),
  },
};

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: E2E.siteUrl, trace: "off" },
  projects: [
    // Creates the league and signs its first Admin in; other tests reuse that session.
    { name: "setup", testMatch: /setup\.ts/, use: chromium },
    {
      name: "chromium",
      use: { ...chromium, storageState: E2E.adminState },
      dependencies: ["setup"],
    },
  ],
  webServer: [
    {
      name: "discord stand-in",
      command: `uv run uvicorn wcd_api.dev.fake_discord:app --port ${E2E.discordPort}`,
      cwd: "../../services/api",
      url: `${E2E.discordUrl}/health`,
      reuseExistingServer: !process.env.CI,
    },
    {
      name: "api",
      command: `rm -f ${E2E.database} && uv run uvicorn wcd_api.main:app --port ${E2E.apiPort}`,
      cwd: "../../services/api",
      url: `${E2E.apiUrl}/health`,
      env: E2E.apiEnv,
      reuseExistingServer: !process.env.CI,
    },
    {
      name: "battle server",
      command: "node --experimental-strip-types tests/serve.ts",
      cwd: "../../services/showdown",
      url: `http://localhost:${E2E.showdownPort}/showdown/info`,
      env: {
        PORT: String(E2E.showdownPort),
        LOGIN_KEY_FILE: E2E.loginKey,
        WCD_API_URL: E2E.apiUrl,
        WCD_BATTLE_SERVER_KEY: E2E.apiEnv.WCD_BATTLE_SERVER_KEY,
      },
      gracefulShutdown: { signal: "SIGTERM", timeout: 5000 }, // it deletes its temp folder
      reuseExistingServer: !process.env.CI,
    },
    {
      name: "web",
      command: `npm run start -- --port ${E2E.sitePort}`,
      url: E2E.siteUrl,
      env: E2E.webEnv,
      reuseExistingServer: !process.env.CI,
    },
  ],
});
