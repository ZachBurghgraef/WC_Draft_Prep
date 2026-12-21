import { describe, it } from "vitest";

// M3 Battle server. ADR 0007: only usernames on a league Roster may log in.
describe("login filter plugin (M3)", () => {
  it.todo("admits a Showdown username on the league roster");
  it.todo("turns away a username that isn't on the roster");
  it.todo("asks the API for the roster at login, so free-agent trades apply at once");
});
