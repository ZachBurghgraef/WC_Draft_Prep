import { expect, test, type Locator, type Page } from "@playwright/test";
import { createLeague, signInWithDiscord } from "./stack";

// M1 season setup and M2 live draft, from an empty League to finished Rosters. It has a League of
// its own, so it can't get in the way of the other tests.

test.use({ storageState: { cookies: [], origins: [] } });

const onBoard = (page: Page, name: string) =>
  page
    .getByRole("region", { name: "Available Pokémon" })
    .getByRole("button", { name: new RegExp(`^${name},`) });
const chosen = async (page: Page, name: string, points: number) => {
  await page.getByRole("textbox", { name: "Search available Pokémon" }).fill(name);
  await onBoard(page, name).click();
  return page.getByRole("button", { name: `Draft ${name} for ${points}` });
};
const draft = async (page: Page, name: string, points: number) =>
  (await chosen(page, name, points)).click();

/** On Season setup, as the Admin. */
const putInPoolA = async (page: Page, coach: string) => {
  await page.getByRole("button", { name: `Add ${coach} to Pool A` }).click();
  await expect(
    page.getByRole("group", { name: "Pool A" }).getByText(coach, { exact: true }),
  ).toBeVisible();
};

test("an admin sets up a season and two coaches draft it live", async ({ page, browser }) => {
  test.setTimeout(120_000);
  await page.goto(createLeague("Draft Test League"));
  await signInWithDiscord(page, "Ash");
  await page.getByRole("link", { name: "Admin" }).click();
  await page.getByLabel("New slot name").fill("Rival");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Rival" }).click();
  const link = await page.getByLabel("Invite link for Rival", { exact: true }).inputValue();
  const gary = await (
    await browser.newContext({ storageState: { cookies: [], origins: [] } })
  ).newPage();
  await gary.goto(link);
  await signInWithDiscord(gary, "Gary");
  await expect(gary.getByRole("link", { name: "Gary" })).toBeVisible();

  // Before there's a season, the planner still shows type coverage but can't save.
  await gary.goto("/planner");
  await expect(gary.getByText(/arrive when an admin sets up the season/)).toBeVisible();
  await expect(gary.getByRole("button", { name: "Save board" })).toHaveCount(0);

  // The Admin makes the season, shortens it, and prices four Pokémon.
  await page.getByRole("link", { name: "Season setup" }).click();
  await page.getByRole("button", { name: "Create season" }).click();
  await putInPoolA(page, "Ash");
  await putInPoolA(page, "Gary");
  await page.getByLabel("Pokémon per roster").fill("2");
  await page.getByLabel("Pick timer (minutes)").fill("0.25");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await page.getByText("Replace the whole list").click();
  const list = page.getByLabel("Point list to paste");
  await list.fill("Garchomp, 19\nPikablu, 3");
  await page.getByRole("button", { name: "Replace the list" }).click();
  await expect(page.getByText("Pikablu, 3", { exact: true })).toBeVisible();
  await list.fill(
    "Garchomp, 19, -\nCorviknight\t12\t15\nPikachu, 1\nPelipper, 6, 8\nToxapex, 9\nKoraidon, ban",
  );
  await page.getByRole("button", { name: "Replace the list" }).click();
  await expect(
    page.getByRole("spinbutton", { name: "Points for Garchomp", exact: true }),
  ).toHaveValue("19");
  await page.getByRole("spinbutton", { name: "Points for Pikachu", exact: true }).fill("2");
  await expect(page.getByLabel("Tera Captain points for Pikachu")).toHaveValue("2");
  await page.getByLabel("Tera Captain points for Pikachu").fill("4");
  await page.getByRole("button", { name: "Save points for Pikachu" }).click();
  await expect(page.getByRole("button", { name: "Save points for Pikachu" })).toBeDisabled();
  await page.reload();
  await expect(
    page.getByRole("spinbutton", { name: "Points for Pikachu", exact: true }),
  ).toHaveValue("2");
  await expect(page.getByLabel("Tera Captain points for Pikachu")).toHaveValue("4");
  await expect(page.getByLabel("Tera Captain points for Garchomp")).toHaveValue("");
  await expect(page.getByRole("group", { name: "Pool A" }).getByRole("listitem")).toContainText([
    "Ash",
    "Gary",
  ]);

  // Gary plans, saves, and finds the board again after a reload.
  await gary.goto("/draft");
  await expect(gary.getByRole("heading", { level: 2, name: "Pool A draft (yours)" })).toBeVisible();
  await gary.getByRole("link", { name: "Plan your draft" }).click();
  await expect(gary.getByRole("heading", { level: 1, name: "Draft Planner" })).toBeVisible();
  await gary.getByRole("textbox", { name: "Search Pokémon" }).fill("koraidon");
  await expect(gary.getByRole("button", { name: /Koraidon/ })).toBeDisabled();
  await gary.getByRole("textbox", { name: "Search Pokémon" }).fill("corviknight");
  await expect(
    gary.getByRole("region", { name: "12 points" }).getByRole("button", { name: /15 as a Tera/ }),
  ).toBeVisible();
  await gary.getByRole("button", { name: /Corviknight/ }).click();
  await expect(gary.getByText("78 of 90 points left")).toBeVisible();
  await gary.getByLabel("Board name").fill("Steel plan");
  await gary.getByRole("button", { name: "Save board" }).click();
  await expect(gary.getByRole("button", { name: "Saved" })).toBeVisible();
  await gary.reload();
  await expect(gary.getByLabel("Board name")).toHaveValue("Steel plan");
  await expect(gary.getByRole("button", { name: "Remove Corviknight" })).toBeVisible();

  // The league page says what comes next, and the prep sheet still shows sample teams.
  await gary.goto("/leagues");
  await gary.getByRole("link", { name: /Draft Test League.*hasn't drafted yet/ }).click();
  await expect(gary.getByText(/Pool A hasn't drafted yet/)).toBeVisible();
  await gary.goto("/prep");
  await expect(gary.getByText(/These are sample rosters/)).toBeVisible();
  await gary.goto("/planner");

  // Gary is already in the room when the Admin starts the draft.
  await gary.getByRole("link", { name: "Draft Board" }).click();
  await expect(gary.getByText(/hasn't started drafting/)).toBeVisible();
  await page.getByRole("link", { name: "Open the Draft Board" }).click();
  await page.getByRole("button", { name: "Start the draft" }).click();
  await expect(gary.getByText("Ash is picking")).toBeVisible();
  await expect(page.getByText("Your pick", { exact: true })).toBeVisible();
  await expect(await chosen(gary, "Toxapex", 9)).toBeDisabled(); // not his turn
  await expect(onBoard(gary, "Toxapex").locator("img")).toHaveAttribute("src", /\/toxapex\.png$/);

  // Each sees the other's picks without reloading, and the Admin can take one back.
  await draft(page, "Garchomp", 19);
  const garyRosters = gary.getByRole("table", { name: "Rosters" });
  await expect(garyRosters.getByText("Garchomp")).toBeVisible();
  // It stays in its column, crossed out.
  await gary.getByRole("textbox", { name: "Search available Pokémon" }).fill("");
  await expect(gary.getByRole("button", { name: /^Garchomp, .*drafted by Ash/ })).toBeDisabled();
  await page.getByRole("button", { name: "Undo last pick" }).click();
  await expect(garyRosters.getByText("Garchomp")).toHaveCount(0);
  await page.getByRole("button", { name: "Pause" }).click();
  await expect(gary.getByText("Paused.")).toBeVisible();
  await page.getByRole("button", { name: "Resume" }).click();
  await draft(page, "Garchomp", 19);

  // The first pick is on the prep sheet already, against a sample until Gary picks.
  const prep = await page.context().newPage();
  await prep.goto("/prep");
  await expect(prep.getByText(/against\s*a sample team, until another coach/)).toBeVisible();
  await expect(prep.getByText("The draft is still going.")).toBeVisible();
  const early = prep.getByRole("list").filter({ hasText: "Garchomp" }).first();
  await expect(early).toContainText("Iron Valiant");
  await expect(early).not.toContainText("Weavile"); // the sample for Ash's own team
  await prep.close();

  // Gary's timer runs out. He makes both picks on his next turn, one from his board.
  await expect(gary.getByText("Your pick (2 picks this turn)")).toBeVisible({ timeout: 25_000 });
  await gary.getByRole("region", { name: "Your boards" }).getByRole("button").click();
  // He chooses the second while the first is still on its way.
  await gary.route(/\/draft\/room$/, async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  await expect(gary.getByRole("button", { name: "Draft Corviknight for 12" })).toBeVisible();
  await gary.getByRole("checkbox", { name: "As a Tera Captain, for 15" }).check();
  await gary.getByRole("button", { name: "Draft Corviknight for 15" }).click();
  await chosen(gary, "Toxapex", 9); // at its normal price: the Tera choice doesn't carry over
  await expect(garyRosters.getByText("Corviknight")).toBeVisible();
  await gary.getByRole("button", { name: "Draft Toxapex for 9" }).click();
  await expect(page.getByRole("table", { name: "Rosters" }).getByText("Toxapex")).toBeVisible();
  await expect(garyRosters.getByText("(catch-up)")).toHaveCount(1);
  // Everyone sees the captain and what's left of the points right away: 90, less 15 and 9.
  await expect(page.getByRole("cell", { name: /Corviknight 15 .*Tera/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /^Gary 66 points left/ })).toContainText(
    "1 of 2 Tera Captains",
  );
  await draft(page, "Pikachu", 2);

  await gary
    .context()
    .newPage()
    .then(async (sheet) => {
      await sheet.goto("/prep");
      await expect(sheet.getByRole("combobox", { name: "Opponent" })).toContainText("Ash");
      await sheet.close();
    });

  // The finished board stays, and coaches can still change their Tera Captains.
  await expect(gary.getByText("The Pool A draft is finished.")).toBeVisible();
  const corviknight = gary.getByRole("checkbox", { name: "Corviknight 12, or 15 as a captain" });
  await expect(corviknight).toBeChecked();
  await expect(gary.getByText("You have 2 of 2 changes left.")).toBeVisible();
  await corviknight.uncheck();
  await gary.getByRole("button", { name: "Save Tera Captains" }).click();
  await expect(gary.getByRole("columnheader", { name: /^Gary .*69 points left/ })).toBeVisible();
  await corviknight.check();
  await gary.getByRole("button", { name: "Save Tera Captains" }).click();
  await expect(gary.getByRole("columnheader", { name: /^Gary .*66 points left/ })).toBeVisible();
  await page.goto("/events");
  await expect(page.getByText("No drafts are coming up.")).toBeVisible();
  await page.getByRole("link", { name: "Drafting Time" }).click();
  await page.getByRole("link", { name: "Pool A Draft Board" }).click();
  await expect(page.getByText("The Pool A draft is finished.")).toBeVisible();

  // From the home page, through the league, to a prep sheet that already has both Rosters.
  await page.goto("/");
  await page.getByRole("main").getByRole("link", { name: "Leagues", exact: true }).click();
  await page.getByRole("link", { name: /Draft Test League.*Your roster is ready/ }).click();
  await expect(page).toHaveURL(/\/leagues\/\d+$/);
  const mine = page.getByRole("list", { name: "Your roster" });
  await expect(mine.getByRole("listitem")).toHaveCount(2);
  await expect(mine).toContainText("Garchomp");
  await expect(page.getByRole("list", { name: "Gary's roster" })).toContainText(
    "Corviknight, Tera Captain",
  );
  await page.getByRole("link", { name: "Prep for Gary" }).click();
  await expect(page.getByRole("combobox", { name: "Opponent" })).toContainText("Gary");
  const speeds = page.getByRole("list").filter({ hasText: "Garchomp" }).first();
  await expect(speeds).toContainText("Toxapex");
  await expect(speeds.getByRole("listitem")).toHaveCount(4);
  await page.getByRole("link", { name: "Matchup facts" }).click();
  await expect(page).toHaveURL(/\/prep\/facts\?vs=\d+$/);
  await expect(page.getByRole("button", { name: /^Pikachu, has a Pin on \d of 2/ })).toBeVisible();

  // Try it out takes the same matchup to Practice.
  await page.getByRole("link", { name: "Try it out" }).click();
  await expect(page).toHaveURL(/\/practice\?vs=\d+$/);
  await expect(page.getByRole("region", { name: "Your side" })).toContainText("Garchomp");
  await expect(page.getByRole("region", { name: "Their side" })).toContainText("Toxapex");
  await page.goBack();

  // Gary's one Tera Captain is ready to pick a type for. Ash has named none, so anyone can Tera.
  const theirTera = page.getByRole("group", { name: "Opponent Tera" });
  await expect(theirTera.getByLabel("Tera Pokémon 1")).toHaveValue("Corviknight");
  await expect(theirTera.getByLabel("Tera Pokémon 2")).toHaveCount(0);
  await expect(
    page.getByRole("group", { name: "Your Roster Tera" }).getByLabel("Tera Pokémon 1"),
  ).toContainText("Pikachu");
  await theirTera.getByLabel("Tera type 1").selectOption("Water");
  await expect(page).toHaveURL(/facts\?vs=\d+&opponent=Corviknight%3AWater$/);

  // Ash swaps Pikachu for a Free Agent, and everyone's pages follow.
  await page.goto("/leagues");
  await page.getByRole("link", { name: /Draft Test League/ }).click();
  await expect(page.getByText("5 of 5 free agent trades left.")).toBeVisible();
  await page.getByRole("link", { name: "Trade for a free agent" }).click();
  const agents = page.getByRole("region", { name: "Free agents" });
  await expect(agents.getByRole("button", { name: /Toxapex/ })).toBeDisabled(); // Gary has it
  await page
    .getByRole("region", { name: "Who to drop" })
    .getByRole("button", { name: /Pikachu/ })
    .click();
  // Pelipper is the only one left that is Water and Flying, can pivot, and has 100 Defense.
  const addFilter = async (name: string) => {
    await agents.getByLabel("Add a filter").selectOption(name);
    return agents.getByRole("group", { name, exact: true });
  };
  const type = await addFilter("Type");
  await type.getByRole("button", { name: "Water" }).click();
  await expect(agents.getByRole("button", { name: /Toxapex/ })).toBeVisible();
  await type.getByRole("button", { name: "Flying" }).click();
  await expect(agents.getByRole("button", { name: /Toxapex/ })).toHaveCount(0);
  await type.getByRole("radio", { name: "Has any of these" }).check();
  await expect(agents.getByRole("button", { name: /Toxapex/ })).toBeVisible();
  await type.getByRole("radio", { name: "Has all of these" }).check();
  await (await addFilter("Pivoting")).getByRole("button", { name: "Any pivot move" }).click();
  const ability = await addFilter("Ability");
  await ability.getByLabel("Ability name").fill("driz");
  await ability.getByRole("button", { name: "Drizzle", exact: true }).click();
  const stats = await addFilter("Base stats");
  await stats.getByLabel("Stat", { exact: true }).selectOption("Defense");
  await stats.getByLabel("Number").fill("100");
  await expect(agents.getByText("No Pokémon match.")).toBeVisible(); // it has exactly 100
  await stats.getByLabel("Comparison").selectOption("at least");
  await expect(agents.getByRole("status")).toHaveText("1 available with these filters");
  await expect(
    agents.getByRole("button", { name: /^Pelipper.*U-turn.*Drizzle, 100 Def/ }),
  ).toBeVisible();
  await stats.getByRole("button", { name: "Remove the Base stats filter" }).click();
  await expect(stats).toHaveCount(0);
  await agents.getByRole("button", { name: "Clear filters" }).click();
  await expect(agents.getByRole("button", { name: /Toxapex/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Search free agents" }).fill("Pelipper");
  await agents.getByRole("button", { name: /^Pelipper/ }).click();
  await page.getByRole("button", { name: "Trade Pikachu for Pelipper" }).click();
  await expect(page.getByText(/This uses 1 of your 5 free agent trades left/)).toBeVisible();
  await page.getByRole("button", { name: "Yes, trade Pikachu for Pelipper" }).click();
  await expect(page).toHaveURL(/\/leagues\/\d+$/);
  await expect(mine).toContainText("Pelipper");
  await expect(mine).not.toContainText("Pikachu");
  await expect(page.getByText("4 of 5 free agent trades left.")).toBeVisible();
  await gary.goto(page.url());
  await expect(gary.getByRole("list", { name: "Free agent trades" })).toContainText(
    /Ash dropped\s*Pikachu\s*for\s*Pelipper/,
  );
  await expect(gary.getByRole("list", { name: "Ash's roster" })).toContainText("Pelipper");
  await gary.getByRole("link", { name: "Prep for Ash" }).click();
  await expect(gary.getByRole("list").filter({ hasText: "Pelipper" }).first()).toBeVisible();
  await gary.goto("/draft/room");
  await expect(gary.getByText(/This is how the draft went/)).toBeVisible();

  // Once a week's deadline has passed, a trade waits for the next week.
  await page.goto("/admin/season");
  await page.getByLabel(/^Weekly deadline/).selectOption("First day of the week");
  await page.getByLabel("Deadline time").fill("00:00");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.goto("/admin/schedule");
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  await page.getByLabel("First day of week 1").fill(yesterday);
  await page.getByRole("button", { name: "Start from a round robin" }).click();
  await page.getByRole("button", { name: "Save the schedule" }).click();
  await expect(page.getByRole("status")).toHaveText("Everything is saved.");
  await page.goto("/leagues");
  await page.getByRole("link", { name: /Draft Test League/ }).click();
  await page.getByRole("link", { name: "Trade for a free agent" }).click();
  await page
    .getByRole("region", { name: "Who to drop" })
    .getByRole("button", { name: /Pelipper/ })
    .click();
  await page.getByRole("textbox", { name: "Search free agents" }).fill("Pikachu");
  await agents
    .getByRole("button", { name: /^Pikachu/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Trade Pelipper for Pikachu" }).click();
  await page.getByRole("button", { name: "Yes, trade Pelipper for Pikachu" }).click();
  await expect(page.getByText("Joining next week: Pikachu.")).toBeVisible();
  await expect(mine).toContainText("Pelipper");
  await expect(mine).not.toContainText("Pikachu");
  await expect(page.getByRole("list", { name: "Free agent trades" })).toContainText(
    /, for matches from /,
  );
  await page.getByRole("link", { name: "Trade for a free agent" }).click();
  await expect(page.getByRole("region", { name: "Who to drop" })).toContainText("Pikachu");

  // A league you aren't in looks like it doesn't exist.
  await page.goto("/leagues/9999");
  await expect(page.getByText(/could not be found/)).toBeVisible();
  await gary.context().close();
});

test("a coach signs up for the league and an admin puts them in a pool", async ({
  page,
  browser,
}) => {
  await page.goto(createLeague("Sign-up Test League"));
  await signInWithDiscord(page, "Lorelei");
  await page.goto("/admin/season");
  await page.getByRole("button", { name: "Create season" }).click();
  const pool = page.getByRole("group", { name: "Pool A" });
  await expect(pool).toBeVisible();

  await page.goto("/admin");
  await page.getByLabel("New slot name").fill("Late");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Late" }).click();
  const link = await page.getByLabel("Invite link for Late", { exact: true }).inputValue();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const bruno = await context.newPage();
  await bruno.goto(link);
  await signInWithDiscord(bruno, "Bruno");
  const main = bruno.getByRole("main");
  await expect(main.getByText("You aren't signed up for Season 1 yet.")).toBeVisible();
  await main.getByRole("link", { name: "Sign up", exact: true }).click();
  await bruno.getByRole("button", { name: "Sign up" }).click();
  const waiting = bruno.getByText("You're signed up. An admin will put you in a pool.");
  await expect(waiting).toBeVisible();

  // Declined, he can sign up again.
  await page.goto("/");
  await expect(page.getByText("1 coach has signed up and needs a pool.")).toBeVisible();
  await page.getByRole("link", { name: "Choose their pools" }).click();
  await page.getByRole("button", { name: "Decline Bruno" }).click();
  await expect(page.getByRole("button", { name: "Decline Bruno" })).toHaveCount(0);
  await bruno.reload();
  await bruno.getByRole("button", { name: "Sign up" }).click();
  await expect(waiting).toBeVisible();

  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Bruno" })).toContainText("signed up");
  await putInPoolA(page, "Bruno");
  await bruno.reload();
  await expect(bruno.getByText(/You're in Pool A/)).toBeVisible();
  await expect(bruno.getByRole("button", { name: "Sign up" })).toHaveCount(0);
  await context.close();
});

test("an admin corrects the rules after the draft, and in a past season", async ({ page }) => {
  await page.goto(createLeague("Correction Test League"));
  await signInWithDiscord(page, "Blue");
  await page.goto("/admin/season");
  await page.getByRole("button", { name: "Create season" }).click();
  await putInPoolA(page, "Blue");
  const size = page.getByLabel("Pokémon per roster");
  const budget = page.getByLabel("Point budget");
  const save = async () => {
    await page.getByRole("button", { name: "Save rules" }).click();
    await expect(page.getByRole("status")).toHaveText("Saved.");
  };
  await size.fill("1");
  await save();
  await page.getByRole("link", { name: "Open the Draft Board" }).click();
  await page.getByRole("button", { name: "Start the draft" }).click();
  await expect(page.getByText("Your pick", { exact: true })).toBeVisible();
  await page.goto("/admin/season");
  await expect(budget).toBeDisabled();
  await page.goto("/draft/room");
  await page.getByRole("textbox", { name: "Search available Pokémon" }).fill("Garchomp");
  await onBoard(page, "Garchomp").click();
  await page.getByRole("button", { name: /^Draft Garchomp for/ }).click();
  await expect(page.getByText("The Pool A draft is finished.")).toBeVisible();

  // The Roster stays, and says what's wrong with it.
  await page.goto("/admin/season");
  const rosters = page.getByRole("list", { name: "Rosters" });
  await expect(rosters).toContainText("Blue");
  await expect(rosters).not.toContainText("Doesn't fit");
  await budget.fill("5");
  await save();
  await expect(rosters).toContainText(/Doesn't fit this season's rules\. It costs \d+ points; the/);
  await page.goto("/leagues");
  await page.getByRole("link", { name: /Correction Test League/ }).click();
  await expect(page.getByText(/the budget is 5\./)).toBeVisible();

  // Once there's a newer Season, the old one can still be opened and put right.
  await page.goto("/admin/season");
  await page.getByLabel("New season name").fill("Season 2");
  await page.getByRole("button", { name: "Create season" }).click();
  await page.getByRole("button", { name: /^Yes/ }).click();
  await page.getByRole("link", { name: "Season 1" }).click();
  await expect(page.getByText(/Season 1 isn't the current season/)).toBeVisible();
  await expect(rosters).toContainText("the budget is 5.");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT, fullPage: true });
  await budget.fill("60");
  await save();
  await expect(rosters).not.toContainText("Doesn't fit");
  await page.getByRole("link", { name: "Open the Draft Board" }).click();
  await expect(page.getByText("This is Season 1, a past season.")).toBeVisible();
  await expect(page.getByText("The Pool A draft is finished.")).toBeVisible();
  await page.goto("/admin/season");
  await expect(budget).toHaveValue("5"); // Season 2 copied it, and stays as it was
});

test("a coach who drafts alone gets their own team on the prep sheet", async ({ page }) => {
  await page.goto(createLeague("Solo Test League"));
  await signInWithDiscord(page, "Red");
  await page.getByRole("link", { name: "Admin" }).click();
  await page.getByRole("link", { name: "Season setup" }).click();
  await page.getByRole("button", { name: "Create season" }).click();
  await putInPoolA(page, "Red");
  await page.getByLabel("Pokémon per roster").fill("2");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  await page.getByText("Replace the whole list").click();
  await page.getByLabel("Point list to paste").fill("Garchomp, 19\nPikachu, 2, 4");
  await page.getByRole("button", { name: "Replace the list" }).click();
  await expect(
    page.getByRole("spinbutton", { name: "Points for Garchomp", exact: true }),
  ).toHaveValue("19");

  await page.goto("/prep");
  await expect(page.getByText(/you haven't drafted anyone yet/)).toBeVisible();
  await page.goto("/draft/room");
  await page.getByRole("button", { name: "Start the draft" }).click();
  await draft(page, "Garchomp", 19);
  await draft(page, "Pikachu", 2);
  await expect(page.getByText("The Pool A draft is finished.")).toBeVisible();
  await page.getByRole("checkbox", { name: /^Pikachu/ }).check();
  await page.getByRole("button", { name: "Save Tera Captains" }).click();
  await expect(page.getByRole("cell", { name: /Pikachu 4 .*Tera/ })).toBeVisible();

  await page.goto("/leagues");
  await page.getByRole("link", { name: /Solo Test League/ }).click();
  await page.getByRole("link", { name: "Open the prep sheet" }).click();
  await expect(page.getByText(/against\s*a sample team, until another coach/)).toBeVisible();
  await expect(page.getByText("The draft is still going.")).toHaveCount(0);
  const speeds = page.getByRole("list").filter({ hasText: "Garchomp" }).first();
  await expect(speeds).toContainText("Pikachu");
  await expect(speeds).not.toContainText("Weavile");
  await page.getByRole("link", { name: "Matchup facts" }).click();
  await expect(
    page.getByRole("group", { name: "Your Roster Tera" }).getByLabel("Tera Pokémon 1"),
  ).toHaveValue("Pikachu");
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
});

test("the planner, the draft and trades all follow the same rules", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto(createLeague("Rules Test League"));
  await signInWithDiscord(page, "Janine");
  await page.goto("/admin/season");
  await page.getByRole("button", { name: "Create season" }).click();
  await putInPoolA(page, "Janine");
  await page.getByLabel("Pokémon per roster").fill("3");
  await page.getByLabel("Point budget").fill("22");
  await page.getByRole("button", { name: "Save rules" }).click();
  await expect(page.getByRole("status")).toHaveText("Saved.");
  const setPrices = async (rotomWash: string) => {
    await page.goto("/admin/season");
    await page.getByText("Replace the whole list").click();
    await page
      .getByLabel("Point list to paste")
      .fill(`Rotom-Wash, ${rotomWash}\nRotom-Mow, 4\nGarchomp, 19\nPelipper, 6, 8\nPikachu, 1`);
    await page.getByRole("button", { name: "Replace the list" }).click();
    await expect(page.getByLabel("Point list to paste")).toHaveValue("");
  };
  await setPrices("10, 8");

  // The planner keeps enough points to fill the Roster, and blocks a second forme.
  await page.goto("/planner");
  const region = page.getByRole("region", { name: "4 points" });
  await page.getByRole("button", { name: /^Rotom-Wash,/ }).click();
  await expect(page.getByText("12 of 22 points left")).toBeVisible();
  await expect(page.getByText(/You can spend up to 11 on your next Pokémon/)).toBeVisible();
  const secondForme = /^Rotom-Mow, .*4 points.*another forme of Rotom-Wash, which you have/;
  await expect(page.getByRole("button", { name: secondForme })).toBeDisabled();
  await expect(region.getByText("another forme of Rotom-Wash, which you have")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Garchomp,/ })).toBeDisabled();

  // A Tera Captain costs its captain price, and is saved with the board.
  const captain = page.getByRole("checkbox", { name: "Rotom-Wash as a Tera Captain, for 8" });
  await captain.check();
  await expect(page.getByText("14 of 22 points left")).toBeVisible();
  await page.getByLabel("Board name").fill("Wash plan");
  await page.getByRole("button", { name: "Save board" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.reload();
  await expect(captain).toBeChecked();
  const problems = page.getByRole("status", { name: "What the draft wouldn't allow" });
  await expect(problems).toHaveCount(0);

  // Comparing two formes shows what a swap would do, and changes nothing on the board.
  const compare = page.getByRole("region", { name: "Compare two Pokémon" });
  await compare.getByLabel("First Pokémon to compare").fill("rotom-wash");
  await compare.getByRole("button", { name: "Rotom-Mow" }).click();
  await expect(compare.getByLabel("Second Pokémon to compare")).toHaveValue("Rotom-Mow");
  await expect(compare.getByText(/14 → 18/)).toBeVisible();
  const list = (within: Locator, name: string) => within.getByRole("list", { name, exact: true });
  await expect(list(compare, "Team typing: worse")).toContainText("Fire: 1 weak, was 0");
  await expect(list(compare, "Team typing: better")).toContainText("Ground: 0 weak, was 1");
  await expect(list(compare, "Key moves: worse")).toHaveText("Hydro Pump");
  await expect(list(compare, "Key moves: better")).toHaveText("Leaf Storm");
  await expect(page.getByText("14 of 22 points left")).toBeVisible();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  // When an Admin changes the rules, the board stays as saved and says what's wrong.
  await setPrices("ban");
  await page.goto("/planner");
  await expect(problems).toContainText("Rotom-Wash: banned this season");
  await expect(page.getByLabel("Board name")).toHaveValue("Wash plan");
  await expect(page.getByRole("button", { name: "Remove Rotom-Wash" })).toBeVisible();
  // It can still be taken off the captains, though it couldn't be made one now.
  await page.getByRole("checkbox", { name: "Rotom-Wash as a Tera Captain" }).click();
  await expect(problems).not.toContainText("Tera Captains");
  await setPrices("10, 8");
  await page.goto("/planner");
  await expect(captain).toBeChecked();
  await expect(problems).toHaveCount(0);

  // The draft room refuses the second forme too.
  await page.goto("/draft/room");
  await page.getByRole("button", { name: "Start the draft" }).click();
  await draft(page, "Rotom-Wash", 10);
  await page.getByRole("textbox", { name: "Search available Pokémon" }).fill("Rotom");
  await expect(onBoard(page, "Rotom-Mow")).toBeDisabled();
  await expect(onBoard(page, "Rotom-Mow")).toHaveAccessibleName(secondForme);
  await draft(page, "Pelipper", 6);
  await draft(page, "Pikachu", 1);
  await expect(page.getByText("The Pool A draft is finished.")).toBeVisible();

  // A trade can swap one forme for the other, but not add the second.
  await page.goto("/leagues");
  await page.getByRole("link", { name: /Rules Test League/ }).click();
  await page.getByRole("link", { name: "Trade for a free agent" }).click();
  const mine = page.getByRole("region", { name: "Who to drop" });
  const mow = page
    .getByRole("region", { name: "Free agents" })
    .getByRole("button", { name: /^Rotom-Mow,/ });
  await mine.getByRole("button", { name: /Pikachu/ }).click();
  await expect(mow).toBeDisabled();
  await expect(mow).toHaveAccessibleName(secondForme);
  await mine.getByRole("button", { name: /Rotom-Wash/ }).click();

  // Pointing at a free agent, with the mouse or the keyboard, shows what the swap would change.
  const changes = page.getByRole("region", { name: "What the trade changes" });
  const types = list(changes, "Your team against each type");
  await expect(types).not.toContainText(/better|worse/);
  await mow.hover();
  await expect(changes).toContainText("Rotom-Wash for Rotom-Mow");
  await expect(changes).toContainText(/Points left 11 \+6/);
  await expect(types).toContainText(/Ground: .* better/);
  await expect(types).toContainText(/Fire: .* worse/);
  await page.getByRole("heading", { name: "Free agent trade" }).hover();
  await expect(types).not.toContainText(/better|worse/);
  await mow.focus();
  await expect(types).toContainText(/Fire: .* worse/);

  // Choosing it opens the full comparison, which can be closed and opened again.
  await mow.click();
  const both = page.getByRole("dialog", { name: "Rotom-Wash compared with Rotom-Mow" });
  await expect(both.getByText(/5 → 11/)).toBeVisible();
  await expect(list(both, "Key moves: better")).toHaveText("Leaf Storm");
  await page.keyboard.press("Escape");
  await expect(both).toHaveCount(0);
  await page.getByRole("button", { name: "Compare them" }).click();
  await page.getByRole("button", { name: "Trade Rotom-Wash for Rotom-Mow" }).click();
  await page.getByRole("button", { name: "Yes, trade Rotom-Wash for Rotom-Mow" }).click();
  await expect(page.getByRole("list", { name: "Your roster" })).toContainText("Rotom-Mow");
});
