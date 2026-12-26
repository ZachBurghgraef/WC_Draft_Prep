import "server-only";
import { cache } from "react";
import { currentCoach } from "@/lib/access/session";
import { leagueSeason } from "@/lib/season/load";
import { siteSections } from "./sections";

/** The signed-in Coach with their sections and Season, or null when signed out. The header and Home
 * share one load. Without an answer about the Season, the sections still show. */
export const loadSite = cache(async () => {
  const coach = await currentCoach().catch(() => null);
  if (!coach) return null;
  const leagueId = coach.slots[0]?.league_id; // one League per site (core spec)
  const season = leagueId === undefined ? null : await leagueSeason(leagueId).catch(() => null);
  const inDraft = season !== null && season.my_pool_id !== null;
  return { coach, season, sections: siteSections({ leagueId, inDraft }) };
});
