import { describe, expect, it } from "vitest";
import { authorizeUrl, decodePending, encodePending } from "./discord";
import { accessMessage } from "./messages";
import { decideAccess, isPublicPath, safeNext } from "./routes";

// M1 Access and league setup. Seam: the check that decides whether a request reaches a page.
// The invite rules themselves (valid, unused, unexpired) are enforced and tested in the API
// (services/api/tests/auth/test_invite_links.py) and end to end in e2e/access.spec.ts.
describe("site access (M1)", () => {
  it("lets anyone see the landing page", () => {
    expect(decideAccess("/", "", false)).toEqual({ kind: "allow" });
  });

  it("sends a signed-out visitor to Discord sign-in from every feature page", () => {
    for (const path of [
      "/planner",
      "/prep",
      "/replays",
      "/graph",
      "/battle",
      "/admin",
      "/account",
    ]) {
      expect(decideAccess(path, "", false)).toEqual({
        kind: "sign-in",
        location: `/sign-in?next=${encodeURIComponent(path)}`,
      });
    }
    expect(decideAccess("/planner", "", true)).toEqual({ kind: "allow" });
  });

  it("keeps a new page private unless it's listed as public", () => {
    expect(isPublicPath("/some-new-page")).toBe(false);
    expect(isPublicPath("/invite/abc")).toBe(true);
    expect(isPublicPath("/auth/discord/callback")).toBe(true);
  });

  it("remembers the page and query a visitor wanted", () => {
    expect(decideAccess("/prep", "?week=3", false)).toEqual({
      kind: "sign-in",
      location: "/sign-in?next=%2Fprep%3Fweek%3D3",
    });
  });

  it("only redirects back to paths on this site", () => {
    expect(safeNext("/planner")).toBe("/planner");
    expect(safeNext("/prep?week=3#speed")).toBe("/prep?week=3#speed");
    for (const bad of [
      "https://evil.example",
      "//evil.example",
      "/\\evil.example",
      "/\t/evil.example",
      "/\n/evil.example",
      "/\t\\evil.example",
      "/.//evil.example",
      "//",
      null,
      "",
    ]) {
      expect(safeNext(bad)).toBe("/");
    }
  });
});

describe("Discord sign-in (M1)", () => {
  it("asks Discord only for the identify scope, with our state", () => {
    const url = new URL(
      authorizeUrl({ clientId: "123", redirectUri: "http://x/auth/discord/callback", state: "s" }),
    );
    expect(url.origin + url.pathname).toBe("https://discord.com/oauth2/authorize");
    expect(url.searchParams.get("scope")).toBe("identify");
    expect(url.searchParams.get("state")).toBe("s");
    expect(url.searchParams.get("response_type")).toBe("code");
  });

  it("round-trips the pending sign-in and rejects junk", () => {
    const p = { state: "s", invite: "tok", next: "/prep" };
    expect(decodePending(encodePending(p))).toEqual(p);
    expect(decodePending("not base64 json")).toBeNull();
    expect(decodePending(undefined)).toBeNull();
  });

  it("explains every refusal in plain words", () => {
    expect(accessMessage("needs-invite")).toMatch(/invite link/);
    expect(accessMessage("something-new")).toMatch(/Try again/);
    expect(accessMessage(null)).toBeNull();
  });
});
