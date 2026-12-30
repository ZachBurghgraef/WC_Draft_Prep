import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { createLeague, E2E, signInWithDiscord } from "./stack";

// M6: watching a finished Battle again, from the Battle Server's report to the match page.

test.use({ storageState: { cookies: [], origins: [] } });

// Stands in for Showdown's scripts, so CI doesn't depend on another site. It prints its log and
// follows the controls without animating.
const STUB = `
  window.$ = function () { return { css() {} }; };
  window.Battle = function (options) {
    this.turn = -1; this.paused = true; this.atQueueEnd = false; this.scene = { updateAcceleration() {} };
    document.querySelector(".battle-log").textContent = options.log.join("\\n");
  };
  Battle.prototype = {
    destroy() {}, setMute() {},
    subscribe(listener) { this.listener = listener; },
    pause() { this.paused = true; this.listener("paused"); },
    play() { this.paused = false; if (this.turn < 1) this.turn = 1; this.listener("playing"); },
    seekTurn(turn) {
      this.atQueueEnd = turn === Infinity;
      if (!this.atQueueEnd) this.turn = turn;
      this.listener("paused");
    },
    setViewpoint(side) { document.querySelector(".battle").textContent = "from " + side; },
  };`;

const key = { "X-WCD-Battle-Server-Key": E2E.apiEnv.WCD_BATTLE_SERVER_KEY };

/** Links a Showdown name the way a Coach does, with the Battle Server's part played here. */
async function linkShowdown(page: Page, name: string) {
  await page.goto("/account");
  await page.getByLabel("Showdown username").fill(name);
  await page.getByRole("button", { name: "Link" }).click();
  await expect(page.getByText("Your code:")).toBeVisible();
  const code = (await page.locator("code").first().innerText()).trim();
  const confirm = await page.request.post(`${E2E.apiUrl}/battle-server/showdown-link`, {
    headers: key,
    data: { name, code },
  });
  expect(confirm.ok()).toBe(true);
}

test("a coach watches a finished battle again on the match's page", async ({ page, browser }) => {
  await page.goto(createLeague("Replay Test League"));
  await signInWithDiscord(page, "Surge");
  await page.getByRole("link", { name: "Admin" }).click();
  await page.getByLabel("New slot name").fill("Rival");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Rival" }).click();
  const link = await page.getByLabel("Invite link for Rival", { exact: true }).inputValue();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const sabrina = await context.newPage();
  await sabrina.goto(link);
  await signInWithDiscord(sabrina, "Sabrina");
  await expect(sabrina.getByRole("link", { name: "Sabrina" })).toBeVisible();
  await linkShowdown(page, "replaysurge");
  await linkShowdown(sabrina, "replaysabrina");

  await page.goto("/admin/season");
  await page.getByRole("button", { name: "Create season" }).click();
  for (const coach of ["Surge", "Sabrina"]) {
    await page.getByRole("button", { name: `Add ${coach} to Pool A` }).click();
    await expect(
      page.getByRole("group", { name: "Pool A" }).getByText(coach, { exact: true }),
    ).toBeVisible();
  }
  await page.goto("/admin/schedule");
  await page.getByLabel("First day of week 1").fill("2026-01-05");
  await page.getByRole("button", { name: "Start from a round robin" }).click();
  await page.getByRole("button", { name: "Save the schedule" }).click();
  await expect(page.getByRole("status")).toHaveText("Everything is saved.");

  // Both press "Play this match", so the battle server knows which one they're about to play.
  for (const coach of [page, sabrina]) {
    await coach.context().setExtraHTTPHeaders({ "X-WCD-Client-IP": "8.8.8.8" });
    await coach.goto("/leagues");
    await coach.getByRole("link", { name: /Replay Test League/ }).click();
    await coach
      .getByText(/Week 1/)
      .last()
      .click(); // it's in the past, so it's folded up
    await coach
      .getByRole("link", { name: /^(Surge vs Sabrina|Sabrina vs Surge)$/ })
      .last()
      .click();
    const opened = coach.waitForEvent("popup");
    await coach.getByRole("link", { name: "Play this match" }).click();
    const client = await opened;
    await expect(client).toHaveURL(E2E.apiEnv.WCD_SHOWDOWN_CLIENT_URL);
    await client.close();
  }
  const started = await page.request.post(`${E2E.apiUrl}/battle-server/match`, {
    headers: key,
    data: { p1: { name: "replaysurge", team: [] }, p2: { name: "replaysabrina", team: [] } },
  });
  expect(started.status()).toBe(200);
  const { match_id } = (await started.json()) as { match_id: number };

  // A Battle recorded from our real server: Garchomp against Blissey, over in 4 turns.
  const recorded = JSON.parse(
    readFileSync(
      join(__dirname, "../../../services/api/tests/battles/recorded_battle.json"),
      "utf8",
    ),
  ) as Record<string, unknown>;
  const report = await page.request.post(`${E2E.apiUrl}/battle-server/battles`, {
    headers: key,
    data: { ...recorded, match_id, p1: "replaysurge", p2: "replaysabrina" },
  });
  expect(report.status()).toBe(201);

  // Someone who didn't enter anything finds it under Results.
  await sabrina.route("https://play.pokemonshowdown.com/**", (route) =>
    route.fulfill({
      contentType: route.request().url().endsWith(".css") ? "text/css" : "text/javascript",
      body: route.request().url().endsWith("/js/battle.js") ? STUB : "",
    }),
  );
  await sabrina.goto("/replays");
  await sabrina.getByRole("link", { name: "Surge beat Sabrina by 2" }).click();
  await sabrina.getByRole("button", { name: "Watch the battle" }).click();
  const scene = sabrina.frameLocator("iframe");
  await expect(scene.locator(".battle-log")).toContainText("|win|Surge");
  await expect(scene.locator(".battle-log")).toContainText("|player|p2|Sabrina|");
  await expect(sabrina.getByText("Turn 1 of 4")).toBeVisible();

  await sabrina.getByRole("button", { name: "Pause" }).click();
  await sabrina.getByRole("button", { name: "Next turn" }).click();
  await expect(sabrina.getByText("Turn 2 of 4")).toBeVisible();
  await sabrina.getByRole("slider", { name: "Turn" }).fill("4");
  await expect(sabrina.getByText("Turn 4 of 4")).toBeVisible();
  await sabrina.getByRole("button", { name: "Next turn" }).click(); // on to the end
  await expect(sabrina.getByRole("button", { name: "Play again" })).toBeVisible();
  await sabrina.getByRole("button", { name: "Previous turn" }).click();
  await expect(sabrina.getByText("Turn 3 of 4")).toBeVisible();
  await sabrina.getByRole("button", { name: "Switch sides" }).click();
  await expect(scene.locator(".battle")).toHaveText("from p2");
  await context.close();
});
