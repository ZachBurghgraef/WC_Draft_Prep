import { expect, test, type Page } from "@playwright/test";

const bar = (page: Page, name: string) => page.getByTestId(`speed-bar you ${name}`);

test.beforeEach(async ({ page }) => {
  await page.goto("/prep/facts");
});

test("a coach assigns a speed to one of their Pokémon", async ({ page }) => {
  await page.getByRole("button", { name: "Garchomp", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Assign a Speed to Garchomp" });
  await dialog.getByLabel("Speed to reach").fill("300");
  await dialog.getByRole("button", { name: /Assign 300.*240 Speed EVs, neutral nature/ }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("figure")).toContainText("Its Speed now: 300.");

  // A speed only a Choice Scarf reaches, then back to one without it.
  await page.getByRole("button", { name: "Garchomp", exact: true }).click();
  await dialog.getByLabel("Speed to reach").fill("499");
  await dialog.getByRole("button", { name: "Assign 499 with Choice Scarf" }).click();
  await page.getByRole("button", { name: "Garchomp", exact: true }).click();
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

test("Pins show one chosen Pokémon against the other team", async ({ page }) => {
  const hoopa = page.getByRole("button", { name: /^Hoopa-Unbound, has a Pin/ });
  const table = page.getByRole("table", { name: "Hoopa-Unbound's Pins" });
  await expect(async () => {
    await hoopa.click();
    await expect(table).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(table.getByRole("row", { name: /^Tyranitar/ })).toContainText(
    /Focus Blast.*70%.*or /,
  );

  const slowking = table.getByRole("row", { name: /^Slowking-Galar/ });
  await slowking.getByRole("button", { name: "Hyperspace Fury" }).click();
  const popUp = page.getByRole("dialog");
  await expect(popUp).toContainText("Hoopa-Unbound's set: Adamant, 252 Atk, Life Orb.");
  await expect(popUp).toContainText("Slowking-Galar can survive with: Colbur Berry");
  await page.keyboard.press("Escape");

  await page.getByRole("button", { name: /^Rillaboom, has a Pin/ }).click();
  await expect(page.getByRole("table", { name: "Rillaboom's Pins" })).toContainText("Garchomp");

  const coverage = page.getByRole("table", { name: "Your Roster STAB coverage" });
  await expect(coverage.getByRole("row", { name: /^Hoopa-Unbound/ })).toContainText("Focus Blast");
});

test("clicking a move adds it to the week's set, and a full set swaps one out", async ({
  page,
}) => {
  const coverage = page.getByRole("table", { name: "Your Roster STAB coverage" });
  const hoopa = coverage.getByRole("row", { name: /^Hoopa-Unbound/ });
  const popUp = page.getByRole("dialog");
  const add = async (move: string) => {
    await expect(async () => {
      await hoopa.getByRole("button", { name: move }).click();
      await expect(popUp).toBeVisible({ timeout: 500 });
    }).toPass();
    await popUp.getByRole("button", { name: `Add ${move}` }).click();
  };
  for (const move of ["Focus Blast", "Gunk Shot", "Energy Ball", "Thunderbolt"]) {
    await add(move);
    await popUp.getByRole("button", { name: "Close" }).click();
  }
  await add("Ice Punch");
  await expect(popUp).toContainText("Which move should Ice Punch replace?");
  await popUp.getByRole("button", { name: "Replace Gunk Shot" }).click();
  await page.reload();
  await expect(hoopa.getByRole("button", { name: /Ice Punch.*in this week's set/ })).toBeVisible();
  await expect(hoopa.getByRole("button", { name: "Gunk Shot", exact: true })).toBeVisible();

  // Only your own Pokémon have a set to add to.
  const theirs = page.getByRole("table", { name: "Opponent STAB coverage" });
  await theirs.getByRole("button", { name: "Hammer Arm" }).click();
  await expect(popUp).toBeVisible();
  await expect(popUp.getByRole("button", { name: /^Add/ })).toHaveCount(0);
});

test("hovering a yellow move shows who it is for", async ({ page }) => {
  const coverage = page.getByRole("table", { name: "Your Roster STAB coverage" });
  const blast = coverage.getByRole("button", { name: "Focus Blast" }).first();
  await expect(async () => {
    await page.mouse.move(0, 0);
    await blast.hover();
    await expect(page.getByRole("tooltip")).toContainText("super effective against Tyranitar", {
      timeout: 500,
    });
  }).toPass();
});

test("the Tera menus change Pins and STAB coverage, and the address keeps them", async ({
  page,
}) => {
  await expect(async () => {
    await page.getByRole("button", { name: /^Hoopa-Unbound, has a Pin/ }).click();
    await expect(page.getByRole("table", { name: "Hoopa-Unbound's Pins" })).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  const yours = page.getByRole("group", { name: "Your Roster Tera" });
  const theirs = page.getByRole("group", { name: "Opponent Tera" });
  await theirs.getByLabel("Tera Pokémon 1").selectOption("Tyranitar");
  await theirs.getByLabel("Tera type 1").selectOption("Ghost");
  const tyranitar = page
    .getByRole("table", { name: "Hoopa-Unbound's Pins" })
    .getByRole("row", { name: /^Tyranitar/ });
  await expect(tyranitar).toContainText("New with Tera");
  await expect(tyranitar).toContainText(/Lost to Tera:.*Focus Blast/);

  await yours.getByLabel("Tera Pokémon 1").selectOption("Clefable");
  await yours.getByLabel("Tera type 1").selectOption("Fire");
  const clefable = page
    .getByRole("table", { name: "Your Roster STAB coverage" })
    .getByRole("row", { name: /^Clefable/ });
  await expect(clefable).toContainText("was 5");

  // Each team has a second one, which can't be the same Pokémon.
  await expect(yours.getByLabel("Tera Pokémon 2")).not.toContainText("Clefable");
  await yours.getByLabel("Tera Pokémon 2").selectOption("Weavile");
  await yours.getByLabel("Tera type 2").selectOption("Fighting");
  const weavile = page
    .getByRole("table", { name: "Your Roster STAB coverage" })
    .getByRole("row", { name: /^Weavile/ });
  await expect(weavile.getByTitle("Fighting").first()).toBeVisible();
  await expect(weavile.getByRole("rowheader")).toContainText("Tera");
  await expect(clefable).toContainText("was 5");
  await page.reload();
  await expect(yours.getByLabel("Tera Pokémon 2")).toHaveValue("Weavile");
  await expect(clefable).toContainText("was 5");
  await yours.getByLabel("Tera Pokémon 1").selectOption("");
  await expect(clefable).not.toContainText("was 5");
  await expect(page).toHaveURL(/facts\?you=Weavile%3AFighting&opponent=Tyranitar%3AGhost$/);
});

test("the boost menu adds Pins and names the moves behind them", async ({ page }) => {
  const menu = page.getByLabel("Boost first");
  const garchomp = page.getByRole("button", { name: /^Garchomp, has a Pin/ }).first();
  await expect(async () => {
    await garchomp.click();
    await expect(page.getByRole("table", { name: "Garchomp's Pins" })).toBeVisible({
      timeout: 500,
    });
  }).toPass();
  await menu.selectOption("+2");
  await expect(garchomp).toHaveAccessibleName(/[1-9]\d* more after the boost/);
  await expect(page.getByText(/^\+2 adds \d+ Pins?\.$/)).toBeVisible();
  await expect(page.getByRole("table", { name: "Garchomp's Pins" })).toContainText("New at +2");

  // The setup move goes in the week's set like any other.
  await page.getByRole("button", { name: "Swords Dance" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Add Swords Dance" }).click();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("button", { name: /Swords Dance.*in this week's set/ }),
  ).toBeVisible();

  // It stays when a Tera is picked and after a reload.
  const yours = page.getByRole("group", { name: "Your Roster Tera" });
  await yours.getByLabel("Tera Pokémon 1").selectOption("Garchomp");
  await yours.getByLabel("Tera type 1").selectOption("Fire");
  await expect(page).toHaveURL(/you=Garchomp%3AFire&boost=2$/);
  await page.reload();
  await expect(menu).toHaveValue("2");
  await menu.selectOption("No boost");
  await expect(page).toHaveURL(/facts\?you=Garchomp%3AFire$/);
  await expect(garchomp).not.toHaveAccessibleName(/after the boost/);
});

test("a Pin that Tera takes and a boost returns is back, not lost", async ({ page }) => {
  await page.goto("/prep/facts?you=Heatran%3ASteel&boost=1");
  const table = page.getByRole("table", { name: "Great Tusk's Pins" });
  await expect(async () => {
    await page
      .getByRole("button", { name: /^Great Tusk, has a Pin/ })
      .first()
      .click();
    await expect(table).toBeVisible({ timeout: 500 });
  }).toPass();
  const heatran = table.getByRole("row", { name: /^Heatran/ });
  await expect(heatran).toContainText(/EarthquakeBack at \+1/);
  await expect(heatran).not.toContainText(/Lost to Tera:.*Earthquake/);
});
