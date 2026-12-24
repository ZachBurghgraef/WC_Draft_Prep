import { expect, test, type Page } from "@playwright/test";

const bar = (page: Page, name: string) => page.getByTestId(`speed-bar you ${name}`);

test.beforeEach(async ({ page }) => {
  await page.goto("/prep/facts");
});

test("a coach assigns a speed to one of their Pokémon", async ({ page }) => {
  await page.getByRole("button", { name: "Garchomp" }).click();
  const dialog = page.getByRole("dialog", { name: "Assign a Speed to Garchomp" });
  await dialog.getByLabel("Speed to reach").fill("300");
  await dialog.getByRole("button", { name: /Assign 300.*240 Speed EVs, neutral nature/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("figure")).toContainText("Its Speed now: 300.");

  // A speed only a Choice Scarf reaches, then back to one without it.
  await page.getByRole("button", { name: "Garchomp" }).click();
  await dialog.getByLabel("Speed to reach").fill("499");
  await dialog.getByRole("button", { name: "Assign 499 with Choice Scarf" }).click();
  await page.getByRole("button", { name: "Garchomp" }).click();
  await dialog.getByLabel("Speed to reach").fill("333");
  await expect(dialog.getByText("takes off its Choice Scarf")).toBeVisible();
});

test("clicking a bar offers that speed, and asks about a Scarf where ranges overlap", async ({
  page,
}) => {
  // A hover before the page is interactive does nothing, so move onto the bar again until it does.
  await expect(async () => {
    await page.mouse.move(0, 0);
    await bar(page, "Amoonguss").hover();
    await expect(page.getByText(/^Speed \d+$/)).toBeVisible({ timeout: 500 });
  }).toPass();

  // Amoonguss's 252+ mark is at 174, inside the range a Choice Scarf gives it.
  const mark = await bar(page, "Amoonguss").locator(".bg-you").last().boundingBox();
  if (!mark) throw new Error("no mark");
  await page.mouse.click(mark.x + mark.width / 2, mark.y + mark.height / 2);
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Speed to reach")).toHaveValue("174");
  await expect(dialog.getByText("With or without a Choice Scarf?")).toBeVisible();
  await expect(dialog.getByRole("button", { name: /^Assign/ })).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a boost moves only that Pokémon, and an opponent's can't be assigned", async ({ page }) => {
  await page.getByLabel("Speed boost for Tyranitar").filter({ visible: true }).selectOption("+1");
  const row = (name: string) =>
    page.getByRole("figure").getByRole("listitem").filter({ hasText: name });
  await expect(row("Tyranitar")).toContainText("364 with 252 and a Speed-raising nature");
  await expect(row("Heatran")).toContainText("278 with 252 and a Speed-raising nature");

  await page.getByTestId("speed-bar opponent Tyranitar").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("the main view answers a matchup at a glance, and links to the facts", async ({ page }) => {
  await page.goto("/prep");
  const speeds = page.getByRole("list").filter({ hasText: "Weavile" }).getByRole("listitem");
  await expect(speeds.first()).toContainText("Weavile125");
  await expect(page.getByRole("row", { name: /Ground/ }).first()).toBeVisible();

  const defog = page.getByRole("list", { name: "removal" }).getByRole("listitem");
  const row = defog.filter({ has: page.getByRole("button", { name: "Defog" }) });
  await expect(row).toContainText("Corviknight: Defog");
  await row.getByRole("button", { name: "Defog" }).click();
  await expect(page.locator("#support-removal-defog")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Matchup facts" }).click();
  await expect(page.getByRole("heading", { name: "Base stats" })).toBeVisible();
});

test("the type chart counts abilities and folds its counts away", async ({ page }) => {
  const chart = page.getByRole("table", { name: "How Your Roster takes each type" });
  await expect(chart.getByTitle("Rotom-Wash takes 0× from Ground with Levitate")).toHaveText("0");
  await expect(chart.getByRole("row", { name: /Immune/ })).toBeVisible();
  await chart.getByRole("button", { name: "Overall" }).click();
  await expect(chart.getByRole("row", { name: /Immune/ })).toHaveCount(0);
});

test("each team's base stats sort on their own", async ({ page }) => {
  const table = (side: string) => page.getByRole("table", { name: `${side} base stats` });
  const first = (side: string) => table(side).getByRole("row").nth(1);
  await expect(first("Your Roster")).toContainText("Weavile");
  await table("Your Roster").getByRole("button", { name: "Atk" }).click();
  await expect(first("Your Roster")).toContainText("Hoopa-Unbound");
  await table("Your Roster").getByRole("button", { name: "Atk" }).click();
  await expect(first("Your Roster")).toContainText("Rotom-Wash");
  await expect(first("Opponent")).toContainText("Iron Valiant");
});

test("a Pin explains the set behind it", async ({ page }) => {
  const pins = page.getByRole("table", { name: "Your Roster Pins" });
  const hoopa = pins.getByRole("row", { name: /^Hoopa-Unbound/ });
  await hoopa.getByRole("button", { name: "Hyperspace Fury" }).last().click();
  const set = page.locator("#pin-you-hoopa-unbound-slowking-galar");
  await expect(set).toContainText("Hoopa-Unbound's set: Adamant, 252 Atk, Life Orb.");
  await expect(set).toContainText("Slowking-Galar can survive with: Colbur Berry");
  await page.keyboard.press("Escape");

  const coverage = page.getByRole("table", { name: "Your Roster STAB coverage" });
  await expect(coverage.getByRole("row", { name: /^Hoopa-Unbound/ })).toContainText("Focus Blast");
});
