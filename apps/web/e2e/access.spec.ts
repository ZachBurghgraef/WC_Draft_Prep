import { expect, test, type Page } from "@playwright/test";
import { E2E, signInWithDiscord } from "./stack";

// M1 access (ADR 0007): invite-only, Discord sign-in, every feature page behind it.

test.describe("signed out", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("a signed-out visitor is sent to Discord sign-in from /planner", async ({ page }) => {
    await page.goto("/planner");
    await expect(page).toHaveURL(/\/sign-in\?next=%2Fplanner/);
    await expect(page.getByRole("link", { name: "Sign in with Discord" })).toBeVisible();
  });

  test("Home asks a signed-out visitor to sign in and shows nothing else", async ({ page }) => {
    const response = await page.goto("/");
    expect(response?.ok()).toBe(true);
    await expect(page.getByRole("link", { name: "Sign in with Discord" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Leagues", exact: true })).toHaveCount(0);
  });

  test("a Discord account without an invite gets no account", async ({ page }) => {
    await page.goto("/sign-in");
    await signInWithDiscord(page, "stranger");
    await expect(page.getByText(/no account for that Discord user/)).toBeVisible();
  });

  test("a forged session cookie doesn't open feature pages", async ({ page, context }) => {
    await context.addCookies([{ name: "wcd_session", value: "forged", url: E2E.siteUrl }]);
    await page.goto("/planner");
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test("an invite link creates an account and lands on the league home", async ({
  page,
  browser,
}) => {
  // The Admin adds a slot and makes its invite link.
  await page.goto("/admin");
  await page.getByLabel("New slot name").fill("Slot 2");
  await page.getByRole("button", { name: "Add slot" }).click();
  await page.getByRole("button", { name: "Create invite link for Slot 2" }).click();
  const link = await page.getByLabel("Invite link for Slot 2", { exact: true }).inputValue();
  expect(link).toContain("/invite/");

  // A new coach, in a fresh browser, opens it and signs in with Discord.
  const timezoneId = "Pacific/Kiritimati"; // 14 hours ahead, so often on the next day already
  const coach = await browser.newContext({
    storageState: { cookies: [], origins: [] },
    timezoneId,
  });
  const coachPage = await coach.newPage();
  await coachPage.goto(link);
  await expect(coachPage.getByText("Slot 2 slot in WC Draft League")).toBeVisible();
  const expires = coachPage.locator("time");
  const day = new Date((await expires.getAttribute("datetime")) ?? "");
  await expect(expires).toHaveText(
    day.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: timezoneId }),
  );
  await signInWithDiscord(coachPage, "Misty");
  await expect(coachPage).toHaveURL(/\/$/);
  await expect(coachPage.getByRole("link", { name: "Misty" })).toBeVisible();

  // The coach asks to link a Showdown username and gets the code to type on the battle server.
  await coachPage.getByRole("link", { name: "Misty" }).click();
  await coachPage.getByLabel("Showdown username").fill("Misty Waterflower");
  await coachPage.getByRole("button", { name: "Link" }).click();
  await expect(coachPage.getByText("Your code:")).toBeVisible();
  const code = (await coachPage.locator("code").first().innerText()).trim();
  expect(code).toMatch(/^[A-Z2-9]{6}$/);
  // The battle server confirms it once the name's owner types the code there.
  const confirm = await coachPage.request.post(`${E2E.apiUrl}/battle-server/showdown-link`, {
    headers: { "X-WCD-Battle-Server-Key": E2E.apiEnv.WCD_BATTLE_SERVER_KEY },
    data: { name: "mistywaterflower", code },
  });
  expect(confirm.ok()).toBe(true);
  await coachPage.reload();
  await expect(coachPage.getByText("Linked: mistywaterflower")).toBeVisible();

  // The link worked once: opening it again shows it's used.
  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  await expect(otherPage.getByText(/already been used/)).toBeVisible();

  // The Admin sees the slot claimed.
  await page.reload();
  await expect(page.getByRole("cell", { name: "Misty", exact: true })).toBeVisible();
  await coach.close();
  await other.close();
});

test("a coach opens the battle server from the site, and only then may their network in", async ({
  page,
  context,
}) => {
  // Caddy sets this header in production; here the browser stands in for it.
  const headers = { "X-WCD-Client-IP": "8.8.8.8" };
  const gate = async () =>
    (await page.request.get(`${E2E.apiUrl}/battle-server/gate`, { headers })).status();
  expect(await gate()).toBe(403);

  await context.setExtraHTTPHeaders(headers);
  await page.goto("/battle");
  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: "Open the battle server" }).click();
  await expect(await opened).toHaveURL(E2E.apiEnv.WCD_SHOWDOWN_CLIENT_URL);
  expect(await gate()).toBe(204);
});

test("a coach deletes their account, and an admin removes a coach", async ({ page, browser }) => {
  async function join(slot: string, username: string): Promise<Page> {
    await page.goto("/admin");
    await page.getByLabel("New slot name").fill(slot);
    await page.getByRole("button", { name: "Add slot" }).click();
    await page.getByRole("button", { name: `Create invite link for ${slot}` }).click();
    const link = await page.getByLabel(`Invite link for ${slot}`, { exact: true }).inputValue();
    const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const coachPage = await context.newPage();
    await coachPage.goto(link);
    await signInWithDiscord(coachPage, username);
    await expect(coachPage.getByRole("link", { name: username })).toBeVisible();
    return coachPage;
  }

  const brock = await join("Slot 3", "Brock");
  await brock.goto("/account");
  await brock.getByRole("button", { name: "Delete my account" }).click();
  await brock.getByRole("button", { name: "Yes, delete my account" }).click();
  await expect(brock).toHaveURL(E2E.siteUrl + "/");
  await expect(brock.getByRole("link", { name: "Sign in", exact: true })).toBeVisible();

  const erika = await join("Slot 4", "Erika");
  await expect(page.getByRole("cell", { name: "Brock", exact: true })).toHaveCount(0);
  await page.reload();
  await page.getByRole("button", { name: "Remove Erika" }).click();
  await page.getByRole("button", { name: "Yes, remove Erika" }).click();
  await expect(page.getByRole("button", { name: "Create invite link for Slot 4" })).toBeVisible();
  await erika.goto("/account");
  await expect(erika).toHaveURL(/\/sign-in/);

  await brock.context().close();
  await erika.context().close();
});
