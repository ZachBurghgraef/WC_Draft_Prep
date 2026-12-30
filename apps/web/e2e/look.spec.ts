import { expect, test } from "@playwright/test";

test("a Coach chooses colors and shapes separately, and both last", async ({ page }) => {
  await page.goto("/account");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-colors", "midnight");
  await expect(html).toHaveAttribute("data-shapes", "crisp");

  await page.getByRole("radio", { name: /Harbor/ }).check();
  await expect(html).toHaveAttribute("data-colors", "harbor");
  await expect(html).toHaveAttribute("data-shapes", "crisp");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(11, 26, 32)");

  await page.getByRole("radio", { name: /Soft/ }).check();
  await page.getByRole("radio", { name: /Midnight/ }).check();
  await expect(html).toHaveAttribute("data-shapes", "soft");
  await page.getByRole("radio", { name: /Harbor/ }).check();

  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  await page.reload();
  await expect(page.getByRole("radio", { name: /Harbor/ })).toBeChecked();
  await expect(page.getByRole("radio", { name: /Soft/ })).toBeChecked();
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0b1a20");
  await page.getByRole("link", { name: "WC Draft League" }).click();
  await expect(page.getByRole("heading", { name: "WC Draft League" })).toBeVisible();
  await expect(html).toHaveAttribute("data-colors", "harbor");
  expect(errors).toEqual([]);
});

test("a saved look that no longer exists falls back to the usual one", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("wcd-colors", "gone");
    localStorage.setItem("wcd-shapes", "gone");
  });
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-colors", "midnight");
  await expect(page.locator("html")).toHaveAttribute("data-shapes", "crisp");
});
