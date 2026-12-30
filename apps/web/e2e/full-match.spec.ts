import { expect, test, type Browser, type Page } from "@playwright/test";
import { pokemon, ScriptedCoach } from "./scripted-coach";
import { createLeague, E2E, runApiModule, signInWithDiscord } from "./stack";

// Whole battles through the real site, API and Battle Server (the pinned Showdown with our overlay).
// Two scripted Coaches play them, so Showdown's own client isn't covered here. Surge attacks and
// Sabrina only protects, so Surge always wins with both Pokémon left.

test.use({ storageState: { cookies: [], origins: [] } });

const SURGE_TEAM = [
  pokemon("mudsdale", "stamina", "earthquake"),
  pokemon("sandaconda", "shedskin", "earthquake"),
].join("]");
const SABRINA_TEAM = [
  pokemon("blissey", "naturalcure", "protect"),
  pokemon("snorlax", "thickfat", "protect"),
].join("]");

/** Two Coaches of a new League, each with a Showdown name linked on the real Battle Server. */
async function twoCoaches(page: Page, browser: Browser, league: string, names: [string, string]) {
  const [first, second] = names;
  await page.goto(createLeague(league));
  await signInWithDiscord(page, first);
  await page.getByRole("link", { name: "Admin" }).click();
  await page.getByLabel("New slot name").fill("Rival");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Rival" }).click();
  const link = await page.getByLabel("Invite link for Rival", { exact: true }).inputValue();
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const rivalPage = await context.newPage();
  await rivalPage.goto(link);
  await signInWithDiscord(rivalPage, second);
  await expect(rivalPage.getByRole("link", { name: second })).toBeVisible();

  const surge = await linkShowdown(page, new ScriptedCoach(first, { terastallize: true }));
  const sabrina = await linkShowdown(rivalPage, new ScriptedCoach(second));
  surge.send(`|/utm ${SURGE_TEAM}`);
  sabrina.send(`|/utm ${SABRINA_TEAM}`);
  return { rivalPage, surge, sabrina };
}

/** Links a Coach's Showdown name: the code comes from the site, and they type it in Showdown. */
async function linkShowdown(page: Page, coach: ScriptedCoach): Promise<ScriptedCoach> {
  await page.goto("/account");
  await page.getByLabel("Showdown username").fill(coach.name);
  await page.getByRole("button", { name: "Link" }).click();
  await expect(page.getByText("Your code:")).toBeVisible();
  const code = (await page.locator("code").first().innerText()).trim();
  await coach.logIn();
  await coach.waitFor(/^>leaguelink\n/);
  coach.send(`|/leaguelink ${code}`);
  await coach.waitFor(/\|popup\|Linked to/);
  await coach.waitFor(/\|title\|Lobby/);
  return coach;
}

/** The room of the battle that just started, once Surge has won it. */
async function playedRoom(coach: ScriptedCoach, format: string): Promise<string> {
  const init = await coach.waitFor(new RegExp(`^>battle-${format}-\\d+\\n\\|init\\|battle`));
  const room = init.slice(1, init.indexOf("\n"));
  await coach.waitFor(new RegExp(`^>${room}\\n[^]*\\|win\\|`), { timeoutMs: 60_000 });
  const log = coach.linesIn(room);
  expect(log.filter((l) => l.startsWith("|faint|"))).toHaveLength(2);
  expect(log.some((l) => l.startsWith("|-terastallize|"))).toBe(true);
  return room;
}

test("a league match is played for the season both coaches chose", async ({ page, browser }) => {
  test.setTimeout(120_000);
  const { rivalPage, surge, sabrina } = await twoCoaches(page, browser, "Full Match League", [
    "MatchSurge",
    "MatchSabrina",
  ]);
  const href = await page
    .goto("/leagues")
    .then(() => page.getByRole("link", { name: /Full Match League/ }).getAttribute("href"));
  const league = /\/leagues\/(\d+)/.exec(href ?? "")![1]!;

  // The exact same Teams in two Seasons, each with a Match left, so only the button can tell.
  const [season1, season2] = JSON.parse(
    runApiModule("wcd_api.dev.two_seasons", league, surge.name, sabrina.name),
  ) as [{ match: number }, { match: number }];
  const matchPage = (match: number) => `/leagues/${league}/matches/${match}`;
  async function pressPlay(coach: Page, match: number) {
    await coach.context().setExtraHTTPHeaders({ "X-WCD-Client-IP": "8.8.8.8" });
    await coach.goto(matchPage(match));
    const opened = coach.waitForEvent("popup");
    await coach.getByRole("link", { name: "Play this match" }).click();
    const client = await opened;
    await expect(client).toHaveURL(E2E.apiEnv.WCD_SHOWDOWN_CLIENT_URL);
    await client.close();
  }

  const format = "gen9wcdraftmatch";
  surge.send(`|/challenge ${sabrina.name}, ${format}`);
  await surge.waitFor(/\|popup\|[^]*Play this match/);

  await pressPlay(page, season2.match);
  await pressPlay(rivalPage, season1.match);
  await surge.challenge(sabrina, format);
  await sabrina.waitFor(/\|popup\|Your league match didn't start/);
  await surge.waitFor(/\|popup\|Your league match didn't start/);

  await pressPlay(rivalPage, season2.match);
  await surge.challenge(sabrina, format);
  await surge.waitFor(/This is your Season 2 week 1 match/);
  const room = await playedRoom(surge, format);
  expect(room).toMatch(/-1$/); // the refused ones never opened a battle
  await surge.waitFor(/Saved to the league site/);

  for (const coach of [page, rivalPage]) {
    await coach.goto(matchPage(season2.match));
    await expect(
      coach.getByText(/Season 2 · Week 1 · MatchSurge beat MatchSabrina by 2/),
    ).toBeVisible();
    await coach.goto(matchPage(season1.match));
    await expect(coach.getByText(/Season 1 · Week 1 · Not played yet/)).toBeVisible();
  }
  surge.close();
  sabrina.close();
  await rivalPage.context().close();
});

test("a scrimmage's stats reach both coaches' Battle pages, and aren't kept", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const { rivalPage, surge, sabrina } = await twoCoaches(page, browser, "Full Scrimmage League", [
    "ScrimSurge",
    "ScrimSabrina",
  ]);
  await page.goto("/battle");
  await expect(page.getByRole("link", { name: "Open the battle server" })).toBeVisible();

  const format = "gen9wcdraftscrimmage";
  await surge.challenge(sabrina, format);
  const room = await playedRoom(surge, format);

  // Surge has the page open already. Sabrina comes to it afterwards.
  const result = { name: "Scrimmage: ScrimSurge beat ScrimSabrina by 2" };
  await expect(page.getByRole("heading", result)).toBeVisible({ timeout: 15_000 });
  await rivalPage.goto("/battle");
  await expect(rivalPage.getByRole("heading", result)).toBeVisible({ timeout: 15_000 });
  for (const coach of [page, rivalPage]) {
    const mudsdale = coach
      .getByRole("list", { name: "ScrimSurge's team" })
      .getByRole("listitem")
      .filter({ hasText: "Mudsdale" });
    await expect(mudsdale).toContainText("2 KOs");
  }
  // Showdown itself never mentions the stats.
  expect(surge.linesIn(room).filter((l) => /league site|KOs/i.test(l))).toEqual([]);

  for (const coach of [page, rivalPage]) {
    const asked = coach.waitForResponse(/\/battle\/scrimmage-stats$/);
    await coach.reload();
    await (await asked).finished();
    await expect(coach.getByRole("link", { name: "Open the battle server" })).toBeVisible();
    await expect(coach.getByRole("heading", { name: /^Scrimmage: / })).toHaveCount(0);
  }
  surge.close();
  sabrina.close();
  await rivalPage.context().close();
});
