import { describe, expect, it } from "vitest";
import type { DraftStatus, Season } from "@/lib/season/types";
import { nextStep, siteSections, whereIs } from "./sections";

const season = (status: DraftStatus, mine: number | null = 1) =>
  ({
    league_id: 7,
    my_slot_id: 3,
    my_pool_id: mine,
    name: "Season 1",
    sign_ups: [],
    pools: [{ id: 1, name: "Pool A", draft_at: "2027-01-02T00:00:00Z", draft_status: status }],
  }) as unknown as Season;

describe("site layout", () => {
  const sections = siteSections({ leagueId: 7, inDraft: true });
  const at = (path: string) => {
    const here = whereIs(sections, path);
    return here && [here.section.label, here.page.label];
  };

  it("has the four sections from the sketch", () => {
    expect(sections.map((s) => s.label)).toEqual(["Event Board", "Leagues", "Practice", "Learn"]);
  });

  it("finds the section and page of a path by its longest match", () => {
    expect(at("/draft")).toEqual(["Event Board", "Drafting Time"]);
    expect(at("/draft/room")).toEqual(["Event Board", "Draft Board"]);
    expect(at("/leagues")).toEqual(["Leagues", "Leagues"]);
    expect(at("/leagues/7")).toEqual(["Leagues", "Teams, schedule and standings"]);
    expect(at("/leagues/7/trade")).toEqual(["Leagues", "Free agent trades"]);
    expect(at("/prep/facts")).toEqual(["Leagues", "Prep sheet"]);
    expect(at("/planner")).toEqual(["Leagues", "Draft planner"]);
    expect(at("/learn/speed-tiers")).toEqual(["Learn", "Learn"]);
    expect(at("/")).toBeNull();
    expect(at("/account")).toBeNull();
  });

  it("offers free agent trades only to a coach in a draft", () => {
    const labels = (inDraft: boolean) =>
      siteSections({ leagueId: 7, inDraft }).flatMap((s) => s.pages.map((p) => p.label));
    expect(labels(true)).toContain("Free agent trades");
    expect(labels(false)).not.toContain("Free agent trades");
  });

  it("links to no league pages for a coach without a league", () => {
    const hrefs = siteSections({ leagueId: undefined, inDraft: false }).flatMap((s) =>
      s.pages.map((p) => p.href),
    );
    expect(hrefs.some((href) => href.includes("undefined"))).toBe(false);
  });
});

describe("next step", () => {
  it("follows the coach's own pool", () => {
    expect(nextStep(season("waiting"))?.href).toBe("/planner");
    expect(nextStep(season("waiting"))?.at).toBe("2027-01-02T00:00:00Z");
    expect(nextStep(season("live"))?.href).toBe("/draft/room");
    expect(nextStep(season("paused"))?.href).toBe("/draft/room");
    expect(nextStep(season("done"))?.href).toBe("/prep");
  });

  it("says a coach's sign-up is waiting, but not someone else's", () => {
    const signedUp = (slot_id: number) => ({
      ...season("waiting", null),
      sign_ups: [{ slot_id, label: "Slot", coach_name: "Misty" }],
    });
    expect(nextStep(signedUp(3))?.text).toMatch(/You're signed up for Season 1/);
    expect(nextStep(signedUp(4))?.text).toMatch(/aren't signed up/);
  });

  it("points a coach without a pool to sign-up, and says nothing before a season", () => {
    expect(nextStep(season("waiting", null))?.href).toBe("/leagues/7/sign-up");
    expect(nextStep(null)).toBeNull();
  });
});
