import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./api";

/** What the league server answers next. */
const answer = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response(JSON.stringify(body), { status, statusText: "As HTTP says it" })),
  );

afterEach(() => vi.unstubAllGlobals());

describe("what a refused request says", () => {
  it.each([
    ["our own refusal", { code: "invite-used", message: "Already used." }, "Already used."],
    ["plain text", "Not Found", "Not Found"],
    ["a list of bad values, which isn't for people", [{ loc: ["name"] }], "As HTTP says it"],
  ])("%s", async (_, detail, message) => {
    answer(422, { detail });
    await expect(api("GET /me", {})).rejects.toMatchObject({ status: 422, message });
  });
});
