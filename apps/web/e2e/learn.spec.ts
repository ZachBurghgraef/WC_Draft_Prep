import { expect, test, type Page } from "@playwright/test";

// The replay's scripts come from play.pokemonshowdown.com. These tests stand in for them, so CI
// doesn't depend on another site: the stub "animates" instantly.
const STUB = `
  window.$ = function () { return { css() {} }; };
  window.Battle = function (options) { this.stepQueue = options.log; };
  Battle.prototype = {
    destroy() {}, setMute() {}, pause() {},
    subscribe(listener) { this.listener = listener; },
    seekTurn() { setTimeout(() => this.listener("atqueueend")); },
    play() { setTimeout(() => this.listener("atqueueend")); },
  };`;

async function stubShowdown(page: Page) {
  await page.route("https://play.pokemonshowdown.com/**", (route) =>
    route.fulfill({
      contentType: route.request().url().endsWith(".css") ? "text/css" : "text/javascript",
      body: route.request().url().endsWith("/js/battle.js") ? STUB : "",
    }),
  );
}

test("a coach watches the mistake, rewinds and plays it better", async ({ page }) => {
  await stubShowdown(page);
  await page.goto("/learn");
  await page.getByRole("link", { name: /Switching defensively/ }).click();
  await page.getByRole("button", { name: "Watch the mistake" }).click();
  await expect(page.getByText("Headlong Rush knocks Heatran out")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "What went wrong" })).toBeVisible();

  await page.getByRole("button", { name: "Rewind and play it yourself" }).click();
  await expect(page.getByRole("button", { name: "Stay in and attack" })).toBeDisabled();
  await page.getByRole("button", { name: "Switch to Corviknight" }).click();
  await expect(page.getByText("Ground moves can't touch it")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Heatran is safe on the bench")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "That's the better play" })).toBeVisible();

  await page.getByRole("link", { name: "Next: Double switching" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Double switching" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Watch the mistake" })).toBeEnabled();
});

test("a lesson still works when Showdown can't be reached", async ({ page }) => {
  await page.clock.install();
  await page.route("https://play.pokemonshowdown.com/**", (route) => route.abort());
  await page.goto("/learn/status");
  await expect(page.getByText("Loading the replay")).toBeVisible();
  // The server already sends "Loading", so the page may not have started its timer yet.
  await expect(async () => {
    await page.clock.fastForward(20_000);
    await expect(page.getByText("The replay couldn't load")).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.getByRole("button", { name: "Watch the mistake" }).click();
  await expect(page.getByText("You took a hit for nothing")).toBeVisible();
});

test("the speed tiers lesson shows the opponent's Speed only once the turn has played", async ({
  page,
}) => {
  await stubShowdown(page);
  await page.goto("/learn/speed-tiers");
  const yours = page.getByRole("listitem").filter({ hasText: "Garchomp" });
  const theirs = page.getByRole("listitem").filter({ hasText: "Zapdos" });
  await expect(yours).toContainText("Its Speed now: 303.");
  await expect(theirs).toContainText("328 with 252 and a Speed-raising nature.");
  await expect(theirs).not.toContainText("Its Speed now");
  // Opened straight from a link, the replay can load before the page does; it must still be used.
  await page.getByRole("button", { name: "Watch the mistake" }).click({ timeout: 5_000 });
  await expect(theirs).toContainText("Its Speed now: 328.");
});
