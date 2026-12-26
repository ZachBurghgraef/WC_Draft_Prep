import { expect, test } from "@playwright/test";
import { createLeague, signInWithDiscord } from "./stack";

// M4: an Admin enters the Schedule and results by hand, in a League of its own. Battles that decide
// a Match are covered by services/showdown/tests and services/api/tests/battles.

test.use({ storageState: { cookies: [], origins: [] } });

test("an admin enters the schedule, a forfeit and a correction", async ({ page, browser }) => {
  await page.goto(createLeague("Schedule Test League"));
  await signInWithDiscord(page, "Brock");
  await page.getByRole("link", { name: "Admin" }).click();
  await page.getByLabel("New slot name").fill("Rival");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Rival" }).click();
  const link = await page.getByLabel("Invite link for Rival", { exact: true }).inputValue();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const erika = await context.newPage();
  await erika.goto(link);
  await signInWithDiscord(erika, "Erika");
  await expect(erika.getByRole("link", { name: "Erika" })).toBeVisible();

  await page.goto("/admin/schedule");
  await expect(page.getByText(/Put at least two coaches in a pool first/)).toBeVisible();
  await page.goto("/admin/season");
  await page.getByRole("button", { name: "Create season" }).click();
  for (const coach of ["Brock", "Erika"]) {
    await page.getByRole("button", { name: `Add ${coach} to Pool A` }).click();
    await expect(
      page.getByRole("group", { name: "Pool A" }).getByText(coach, { exact: true }),
    ).toBeVisible();
  }

  // A round robin of two is one week. She adds a secret one, long before it starts.
  await page.goto("/admin");
  await page.getByRole("main").getByRole("link", { name: "Schedule", exact: true }).click();
  await page.getByLabel("First day of week 1").fill("2026-01-05");
  await page.getByRole("button", { name: "Start from a round robin" }).click();
  await expect(page.getByLabel("Kind of week 2")).toHaveValue("catch-up");
  await page.getByRole("button", { name: "Add a week" }).click();
  await page.getByLabel("Kind of week 2").selectOption("rivalry");
  await page.getByLabel("First day of week 2").fill("2090-01-02");
  await page.getByLabel("First day of week 3").fill("2090-01-09");
  await page.getByRole("button", { name: "Add a match to week 2" }).click();
  await page.getByLabel("First coach in week 2, match 1").selectOption("Erika");
  await page.getByRole("button", { name: "Save the schedule" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Choose both coaches for every match in week 2.",
  );
  await page.getByLabel("Second coach in week 2, match 1").selectOption("Brock");
  await expect(page.getByText("Erika and Brock play in week 1 too.")).toBeVisible();
  await page.getByRole("button", { name: "Save the schedule" }).click();
  await expect(page.getByRole("status")).toHaveText("Everything is saved.");

  // Erika sees week 1, but not who plays in the Rivalry Week, and can't enter results.
  await erika.goto("/leagues");
  await erika.getByRole("link", { name: /Schedule Test League/ }).click();
  await erika.getByText(/Week 2/).click();
  await expect(erika.getByText(/stays secret until this week begins/)).toBeVisible();
  await erika.getByRole("link", { name: "Brock vs Erika" }).click();
  await expect(erika.getByRole("heading", { name: "Brock vs Erika" })).toBeVisible();
  await expect(erika.getByRole("button", { name: "Save the result" })).toHaveCount(0);

  await page.goto(erika.url());
  await page.getByLabel("Result", { exact: true }).selectOption("Brock forfeited");
  await page.getByRole("button", { name: "Save the result" }).click();
  await expect(page.getByText("Erika won, Brock forfeited")).toBeVisible();
  await page.getByLabel("Result", { exact: true }).selectOption("Brock won");
  await page.getByRole("spinbutton", { name: "with Pokémon left" }).fill("2");
  await page.getByRole("button", { name: "Save the result" }).click();
  await expect(page.getByText("Brock beat Erika by 2")).toBeVisible();
  await erika.reload();
  await expect(erika.getByText("Brock beat Erika by 2")).toBeVisible();

  // A decided Match stays put until its result is cleared.
  await page.goto("/admin/schedule");
  await expect(page.getByLabel("First coach in week 1, match 1")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Remove week 1" })).toHaveCount(0);
  await page.goto(erika.url());
  await page.getByRole("button", { name: "Clear the result" }).click();
  await page.getByRole("button", { name: "Yes, clear the result" }).click();
  await expect(page.getByText("Week 1 · Not played yet")).toBeVisible();
  await context.close();
});
