import { expect, test } from "@playwright/test";

// Smoke test: every page in the nav renders. Grows into per-feature flows as milestones land.
const pages = [
  { path: "/events", heading: "Event Board" },
  { path: "/draft", heading: "Drafting Time" },
  { path: "/leagues", heading: "Leagues" },
  { path: "/planner", heading: "Draft Planner" },
  { path: "/draft/room", heading: "Draft Board" },
  { path: "/admin/season", heading: "Season setup" },
  { path: "/prep", heading: "Prep Sheet" },
  { path: "/replays", heading: "Results" },
  { path: "/graph" },
  { path: "/battle" },
  { path: "/practice", heading: "Practice" },
  { path: "/learn", heading: "Learn" },
];

test("home page shows a signed-in coach the sections", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.ok()).toBe(true);
  const main = page.getByRole("main");
  for (const section of ["Event Board", "Leagues", "Practice", "Learn"]) {
    await expect(main.getByRole("link", { name: section, exact: true })).toBeVisible();
  }
});

// Every page Home links to opens, and the header marks its section.
test("the sections lead to their pages", async ({ page }) => {
  await page.goto("/");
  const lists = page.getByRole("main").getByRole("list");
  await expect(lists.first()).toBeVisible();
  const hrefs = await page
    .getByRole("main")
    .getByRole("listitem")
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => link.getAttribute("href") ?? ""));
  expect(hrefs.length).toBeGreaterThan(8);
  for (const href of new Set(hrefs)) {
    const response = await page.goto(href);
    expect(response?.ok(), href).toBe(true);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(
      page.getByRole("navigation", { name: "Site" }).locator("a[aria-current]"),
      href,
    ).toHaveCount(1);
  }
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
