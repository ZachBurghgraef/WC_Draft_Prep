import { expect, test } from "@playwright/test";

// Smoke test: every page in the nav renders. Grows into per-feature flows as milestones land.
const pages = [
  { path: "/leagues", heading: "Leagues" },
  { path: "/planner", heading: "Draft Planner" },
  { path: "/draft/room", heading: "Draft room" },
  { path: "/admin/season", heading: "Season setup" },
  { path: "/prep", heading: "Prep Sheet" },
  { path: "/replays" },
  { path: "/graph" },
  { path: "/battle" },
  { path: "/learn", heading: "Learn" },
];

test("home page shows a signed-in coach the sections", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  await expect(page.getByRole("main").getByRole("link", { name: /^Draft/ })).toBeVisible();
});

for (const { path, heading } of pages) {
  test(`${path} renders`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.ok()).toBe(true);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  });
}

test("planner search adds a Pokémon to the board", async ({ page }) => {
  await page.goto("/planner");
  await page.getByRole("textbox").fill("garchomp");
  await page
    .getByRole("button", { name: /Garchomp/ })
    .first()
    .click();
  await expect(page.getByText("Garchomp").first()).toBeVisible();
});
