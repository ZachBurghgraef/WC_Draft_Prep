import "server-only";
import { api } from "@/lib/access/api";
import { requireCoach, sessionToken } from "@/lib/access/session";
import { listDraftableSpecies } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { draftedTeams, teamsSoFar, type Team } from "./teams";
import type { Board, DraftMon, DraftRoom, DraftStatus, Season, TierEntry, Trades } from "./types";

/** The current Season of the signed-in Coach's League, or null before there is one. */
export async function currentSeason(): Promise<Season | null> {
  const coach = await requireCoach();
  const league = coach.slots[0]?.league_id; // one League per site (core spec)
  if (league === undefined) return null;
  return leagueSeason(league);
}

/** A League's current Season, or null before there is one. */
export async function leagueSeason(leagueId: number): Promise<Season | null> {
  // The site can be deployed before the server has join_requests.
  type Answer = Omit<Season, "join_requests"> & Partial<Season>;
  const season = await api<Answer | null>(`/leagues/${leagueId}/season`, {
    token: await sessionToken(),
  });
  return season && { ...season, join_requests: season.join_requests ?? [] };
}

/** Every finished Roster in the Season, from all of its Pools. */
export async function seasonTeams(season: Season): Promise<Team[]> {
  return draftedTeams(await draftRooms(season, ["done"]));
}

/** Every Roster in the Season with at least one Pick, finished or not. */
export async function seasonTeamsSoFar(season: Season): Promise<Team[]> {
  return teamsSoFar(await draftRooms(season, ["live", "paused", "done"]));
}

async function draftRooms(season: Season, statuses: readonly DraftStatus[]): Promise<DraftRoom[]> {
  const token = await sessionToken();
  return Promise.all(
    season.pools
      .filter((pool) => statuses.includes(pool.draft_status))
      .map((pool) => api<DraftRoom>(`/pools/${pool.id}/draft`, { token })),
  );
}

/** Every Free Agent Trade in the Season, and whether there can be more. */
export async function seasonTrades(season: Season): Promise<Trades> {
  return api<Trades>(`/seasons/${season.id}/trades`, { token: await sessionToken() });
}

/** Every Pokémon in the Season's format with its picture, types and Point Value, sorted by name. */
export async function seasonMons(season: Season): Promise<DraftMon[]> {
  const entries = await api<TierEntry[]>(`/seasons/${season.id}/tier-list`, {
    token: await sessionToken(),
  });
  const species = new Map(listDraftableSpecies(getFormat(season.format_id)).map((s) => [s.id, s]));
  return entries.map((e) => ({
    id: e.species_id,
    name: e.name,
    sprite: species.get(e.species_id)?.sprite ?? e.species_id,
    types: species.get(e.species_id)?.types ?? [],
    points: e.points,
    teraPoints: e.tera_points,
    banned: e.banned,
  }));
}

export async function myBoards(season: Season): Promise<Board[]> {
  return api<Board[]>(`/seasons/${season.id}/boards`, { token: await sessionToken() });
}
