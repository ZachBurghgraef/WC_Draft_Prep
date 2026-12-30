import { expect, test } from "@playwright/test";
import { createLeague, signInWithDiscord } from "./stack";

// M4: an Admin enters the Schedule and results by hand, in a League of its own. Battles that decide
// a Match are covered by services/showdown/tests and services/api/tests/battles.

test.use({ storageState: { cookies: [], origins: [] } });

test("an admin enters the schedule and results, and two coaches postpone a match", async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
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

  await page.goto("/admin");
  await expect(
    page.getByRole("list", { name: "Matches that need an admin" }).getByRole("listitem"),
  ).toHaveText(/Brock vs Erika, week 1: .*the deadline passed with no time agreed/);
  await page.goto(erika.url());

  // Its deadline is long gone, so only the admin can postpone it. It lands in the secret week,
  // where everyone can still see this one.
  await erika.reload();
  await expect(erika.getByRole("heading", { name: "Agree when to play" })).toBeVisible();
  await expect(erika.getByRole("button", { name: /Suggest postponing/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Postpone it for them" }).click();
  await page.getByRole("button", { name: "Yes, postpone it for them" }).click();
  await expect(page.getByText("Week 2 · Not played yet · postponed once")).toBeVisible();
  await expect(page.getByRole("option", { name: "Both forfeited" })).toBeDisabled();

  // It's only the admin's to decide if it was postponed more than twice, or missed its deadline.
  await page.goto("/admin");
  await expect(page.getByText("Matches that need an admin")).toHaveCount(0);
  await page.goto(erika.url());

  // They agree a time, then postpone it themselves.
  await erika.reload();
  await erika.getByLabel("Suggest a time").fill("2090-01-03T19:00");
  await erika.getByRole("button", { name: "Suggest it" }).click();
  await expect(erika.getByText(/You suggested playing on .*Waiting for Brock/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/Erika suggested playing on/)).toBeVisible();
  await page.getByRole("button", { name: "Agree", exact: true }).click();
  await expect(page.getByText(/agreed for Tue, Jan 3, 7:00 PM/)).toBeVisible();
  await page.getByRole("button", { name: "I'll be late or can't make it" }).click();
  await expect(page.getByText("You said you'll be late or can't make it.")).toBeVisible();
  await page.getByRole("button", { name: "Suggest postponing to the next week" }).click();
  await expect(page.getByText(/You suggested postponing/)).toBeVisible();
  await erika.goto("/leagues");
  await erika.getByRole("link", { name: /Schedule Test League/ }).click();
  await erika.getByText(/Week 2/).click();
  await expect(erika.getByText("Waiting for your answer")).toBeVisible();
  await erika.getByRole("link", { name: "Brock vs Erika" }).click();
  await erika.getByRole("button", { name: "Agree", exact: true }).click();
  await expect(erika.getByText("Week 3 · Not played yet · postponed 2 times")).toBeVisible();

  // Week 2 is next. She doesn't know if she plays in it, but is asked when she's free.
  await erika.goto("/leagues");
  await erika.getByRole("link", { name: /Schedule Test League/ }).click();
  await expect(erika.getByText(/Say when you can play in week 2 by/)).toBeVisible();
  await erika.getByRole("link", { name: "Say when you're free" }).click();
  const saturday = erika.getByRole("group", { name: "Saturday, January 7" });
  await saturday.getByText("7 PM", { exact: true }).click();
  await saturday.getByText("8 PM", { exact: true }).click();
  await erika.getByRole("button", { name: "Save these times" }).click();
  await expect(erika.getByRole("status")).toHaveText("Your times are saved.");
  await erika.reload();
  await expect(saturday.getByRole("checkbox", { name: "8 PM" })).toBeChecked();
  await expect(erika.getByRole("checkbox", { checked: true })).toHaveCount(2);
  await erika.getByRole("link", { name: "← Schedule Test League" }).click();
  await expect(erika.getByText(/You've said when you can play in week 2/)).toBeVisible();

  // The next season starts early. The match left in this one can still be found and changed.
  await page.goto("/admin/season");
  await page.getByLabel("New season name").fill("Season 2");
  await page.getByRole("button", { name: "Create season" }).click();
  await expect(page.getByText(/Matches left in Season 1 can still be played/)).toBeVisible();
  await page.getByRole("button", { name: "Yes, create season" }).click();
  await expect(page.getByRole("link", { name: "Season 2 (current)" })).toBeVisible();
  await erika.reload();
  await expect(erika.getByRole("heading", { name: "Still to play from Season 1" })).toBeVisible();
  await expect(erika.getByText(/You've said when you can play in week 2/)).toBeVisible();
  await erika.getByRole("link", { name: "Change it" }).click();
  await expect(saturday.getByRole("checkbox", { name: "8 PM" })).toBeChecked();
  await erika.getByRole("link", { name: "← Schedule Test League" }).click();
  await erika.getByRole("link", { name: "Brock vs Erika" }).click();
  await expect(erika.getByText("Season 1 · Week 3 · Not played yet")).toBeVisible();
  await erika.getByLabel("Suggest a time").fill("2090-01-10T19:00");
  await erika.getByRole("button", { name: "Suggest it" }).click();
  await expect(erika.getByText(/You suggested playing on/)).toBeVisible();
  await page.goto("/admin/schedule");
  await page.getByRole("link", { name: "Season 1 (matches left)" }).click();
  await expect(page.getByLabel("Kind of week 3")).toHaveValue("catch-up");

  // Once it's decided, the league page is only about the new season.
  await page.goto(erika.url());
  await page.getByLabel("Result", { exact: true }).selectOption("Brock won");
  await page.getByRole("spinbutton", { name: "with Pokémon left" }).fill("1");
  await page.getByRole("button", { name: "Save the result" }).click();
  await expect(page.getByText("Brock beat Erika by 1")).toBeVisible();
  await erika.goto("/leagues");
  await erika.getByRole("link", { name: /Schedule Test League/ }).click();
  await expect(erika.getByText(/Season 2 ·/)).toBeVisible();
  await expect(erika.getByText("Still to play from Season 1")).toHaveCount(0);
  await context.close();
});
