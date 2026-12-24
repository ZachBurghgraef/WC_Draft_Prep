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
  await bar(page, "Amoonguss").hover();
  await expect(page.getByText(/^Speed \d+$/)).toBeVisible();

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
  const row = (name: string) => page.getByRole("listitem").filter({ hasText: name });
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

  const defog = page.getByRole("row", { name: /Defog/ });
  await expect(defog).toContainText("Corviknight");
  await defog.getByRole("button", { name: "Defog" }).click();
  await expect(page.locator("#move-defog")).toBeVisible();
  await page.keyboard.press("Escape");

  await page.getByRole("link", { name: "Matchup facts" }).click();
  await expect(page.getByRole("heading", { name: "Base stats" })).toBeVisible();
});
