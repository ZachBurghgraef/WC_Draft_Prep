import { expect, test as setup } from "@playwright/test";
import { createLeague, E2E, signInWithDiscord } from "./stack";

setup("the first Admin claims the league's Admin slot", async ({ page }) => {
  await page.goto(createLeague("WC Draft League"));
  await expect(page.getByText("Admin slot in WC Draft League")).toBeVisible();
  await signInWithDiscord(page, "Zach");
  await expect(page).toHaveURL(E2E.siteUrl + "/");
  await expect(page.getByRole("link", { name: "Admin" })).toBeVisible();
  await page.context().storageState({ path: E2E.adminState });
});
