import type { DraftCoach, DraftMon, SeasonSettings } from "./types";

type Limits = Pick<SeasonSettings, "tera_captains" | "tera_budget">;

/** What a Coach's Tera Captains cost together so far. */
export function captainPoints(coach: DraftCoach, byId: ReadonlyMap<string, DraftMon>): number {
  return coach.tera_captains.reduce((sum, id) => sum + (byId.get(id)?.teraPoints ?? 0), 0);
}

/** Why this Coach can't draft this Pokémon as a Tera Captain, or null if they can. The API checks
 * the same things again. */
export function whyNotCaptain(
  mon: DraftMon,
  coach: DraftCoach,
  limits: Limits,
  byId: ReadonlyMap<string, DraftMon>,
): string | null {
  if (mon.teraPoints === null) return `${mon.name} can't be a Tera Captain`;
  if (coach.tera_captains.length >= limits.tera_captains) return "you have all your Tera Captains";
  const left = limits.tera_budget - captainPoints(coach, byId);
  if (mon.teraPoints > left) return `you have ${left} captain points left`;
  if (mon.teraPoints > coach.most_for_next_pick) return "more than you can spend on this pick";
  return null;
}
