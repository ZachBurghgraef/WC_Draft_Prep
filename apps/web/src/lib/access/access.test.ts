import { describe, it } from "vitest";

// M1 Access and league setup. Seam: the check that decides whether a request reaches a page.
describe("site access (M1)", () => {
  it.todo("lets anyone see the landing page");
  it.todo("sends a signed-out visitor to Discord sign-in from every feature page");
  it.todo("creates an account only through a valid, unused Invite Link");
  it.todo("refuses an expired or already-used Invite Link");
  it.todo("shows the admin panel only to Admins");
});
