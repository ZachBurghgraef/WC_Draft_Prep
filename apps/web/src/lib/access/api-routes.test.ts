import { describe, expect, it } from "vitest";
import { fillIn } from "./api-routes";

describe("asking the API for a route", () => {
  it("fills in the address", () => {
    expect(
      fillIn("DELETE /seasons/{season_id}/boards/{board_id}", {
        path: { season_id: 3, board_id: 12 },
      }),
    ).toEqual({ method: "DELETE", address: "/seasons/3/boards/12" });
  });

  it("escapes values, so one can't change which route is asked", () => {
    expect(fillIn("GET /invites/{token}", { path: { token: "a/../b?c" } }).address).toBe(
      "/invites/a%2F..%2Fb%3Fc",
    );
  });

  it("adds a query, leaving out what isn't given", () => {
    const path = { pool_id: 1 };
    expect(fillIn("GET /pools/{pool_id}/draft", { path, query: { after: 0 } }).address).toBe(
      "/pools/1/draft?after=0",
    );
    expect(fillIn("GET /pools/{pool_id}/draft", { path, query: { after: null } }).address).toBe(
      "/pools/1/draft",
    );
  });
});
