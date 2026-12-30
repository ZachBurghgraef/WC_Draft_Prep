import "server-only";
import { api, ApiError } from "@/lib/access/api";
import { requireCoach, sessionToken } from "@/lib/access/session";
import { listDraftableSpecies } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { searchFacts } from "./search-facts";
import type { SearchFacts } from "./mon-search";
import { draftedTeams, teamsSoFar, type Team } from "./teams";
import type {
  BattleStats,
  DefenseBoost,
  Board,
  BoardAnswer,
  DraftMon,
  DraftRoom,
  DraftStatus,
  MatchAlert,
  PoolStandings,
  SavedBattle,
  Season,
  SeasonAnswer,
  SeasonName,
  SeasonPokemon,
  TimeRange,
  Trades,
  Week,
} from "./types";

/** The current Season of the signed-in Coach's League, or null before there is one. */
export async function currentSeason(): Promise<Season | null> {
  const coach = await requireCoach();
  const league = coach.slots[0]?.league_id; // one League per site (core spec)
  if (league === undefined) return null;
  return leagueSeason(league);
}

/** A League's current Season, or null before there is one. */
export async function leagueSeason(leagueId: number): Promise<Season | null> {
  const season = await api("GET /leagues/{league_id}/season", {
    path: { league_id: leagueId },
    token: await sessionToken(),
  });
  return season && filledIn(season);
}

/** One of a League's Seasons by its id, or null if the League has no such Season. */
export async function pastSeason(leagueId: number, seasonId: number): Promise<Season | null> {
  if (!Number.isInteger(seasonId)) return null;
  try {
    const season = await api("GET /seasons/{season_id}", {
      path: { season_id: seasonId },
      token: await sessionToken(),
    });
    return season.league_id === leagueId ? filledIn(season) : null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

/** Every Season of a League, newest first. */
export async function leagueSeasons(leagueId: number): Promise<SeasonName[]> {
  try {
    return await api("GET /leagues/{league_id}/seasons", {
      path: { league_id: leagueId },
      token: await sessionToken(),
    });
  } catch (error) {
    // The site can be deployed before the server has this.
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}

/** Older Seasons of a League that still have Matches to play, newest first. */
export async function unfinishedSeasons(leagueId: number): Promise<Season[]> {
  try {
    const names = await api("GET /leagues/{league_id}/unfinished-seasons", {
      path: { league_id: leagueId },
      token: await sessionToken(),
    });
    const seasons = await Promise.all(names.map(({ id }) => pastSeason(leagueId, id)));
    return seasons.filter((season) => season !== null);
  } catch (error) {
    // The site can be deployed before the server has this.
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}

/** The Season a Match belongs to, with its weeks: the current one or any before it. null: the
 * League has no such Match, or it's still a secret. */
export async function seasonOfMatch(
  leagueId: number,
  matchId: string,
): Promise<{ season: Season; weeks: Week[] } | null> {
  const current = await leagueSeason(leagueId);
  const older = (await leagueSeasons(leagueId)).filter(({ id }) => id !== current?.id);
  const has = (weeks: Week[]) =>
    weeks.some((week) => week.matches.some((match) => String(match.id) === matchId));
  if (current) {
    const { weeks } = await seasonSchedule(current);
    if (has(weeks)) return { season: current, weeks };
  }
  for (const { id } of older) {
    const season = await pastSeason(leagueId, id);
    if (!season) continue;
    const { weeks } = await seasonSchedule(season);
    if (has(weeks)) return { season, weeks };
  }
  return null;
}

function filledIn(season: SeasonAnswer): Season {
  return {
    ...season,
    sign_ups: season.sign_ups ?? [],
    rules_fixed: season.rules_fixed ?? season.drafting_started,
  };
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
      .map((pool) => api("GET /pools/{pool_id}/draft", { path: { pool_id: pool.id }, token })),
  );
}

/** Every Free Agent Trade in the Season, and whether there can be more. */
export async function seasonTrades(season: Season): Promise<Trades> {
  return api("GET /seasons/{season_id}/trades", {
    path: { season_id: season.id },
    token: await sessionToken(),
  });
}

/** The Season's weeks with their Matches, and every Pool's standings. No weeks: none are entered. */
export async function seasonSchedule(
  season: Season,
): Promise<{ weeks: Week[]; standings: PoolStandings[] }> {
  const token = await sessionToken();
  try {
    const [weeks, standings] = await Promise.all([
      api("GET /seasons/{season_id}/schedule", { path: { season_id: season.id }, token }),
      api("GET /seasons/{season_id}/standings", { path: { season_id: season.id }, token }),
    ]);
    return { weeks, standings };
  } catch (error) {
    // The site can be deployed before the server has these.
    if (error instanceof ApiError && error.status === 501) return { weeks: [], standings: [] };
    throw error;
  }
}

/** When the signed-in Coach said they're free that week, or null if they haven't. undefined: the
 * server can't take it yet. */
export async function myAvailability(
  season: Season,
  week: number,
): Promise<TimeRange[] | null | undefined> {
  try {
    const answer = await api("GET /seasons/{season_id}/weeks/{number}/availability", {
      path: { season_id: season.id, number: week },
      token: await sessionToken(),
    });
    return answer && answer.times;
  } catch (error) {
    // The site can be deployed before the server has this.
    if (error instanceof ApiError && error.status === 501) return undefined;
    throw error;
  }
}

/** Every Match an Admin should look at. */
export async function matchAlerts(season: Season): Promise<MatchAlert[]> {
  try {
    return await api("GET /admin/seasons/{season_id}/match-alerts", {
      path: { season_id: season.id },
      token: await sessionToken(),
    });
  } catch (error) {
    // The site can be deployed before the server has these.
    if (error instanceof ApiError && error.status === 501) return [];
    throw error;
  }
}

/** What each Pokémon has done for each Coach so far, in no order. */
export async function seasonPokemon(season: Season): Promise<SeasonPokemon[]> {
  try {
    return await api("GET /seasons/{season_id}/pokemon-stats", {
      path: { season_id: season.id },
      token: await sessionToken(),
    });
  } catch (error) {
    // The site can be deployed before the server has these.
    if (error instanceof ApiError && error.status === 501) return [];
    throw error;
  }
}

/** Every move like Iron Defense used in the Season, for `flipsMatchup` to judge. */
export async function defenseBoosts(season: Season): Promise<DefenseBoost[]> {
  try {
    return await api("GET /seasons/{season_id}/defense-boosts", {
      path: { season_id: season.id },
      token: await sessionToken(),
    });
  } catch (error) {
    // The site can be deployed before the server has these.
    if (error instanceof ApiError && error.status === 404) return [];
    throw error;
  }
}

export async function battleStats(leagueId: number, battleId: number): Promise<BattleStats> {
  return api("GET /leagues/{league_id}/battles/{battle_id}/stats", {
    path: { league_id: leagueId, battle_id: battleId },
    token: await sessionToken(),
  });
}

/** A finished Battle to watch again. null: the server can't send it yet. */
export async function savedBattle(leagueId: number, battleId: number): Promise<SavedBattle | null> {
  try {
    return await api("GET /leagues/{league_id}/battles/{battle_id}", {
      path: { league_id: leagueId, battle_id: battleId },
      token: await sessionToken(),
    });
  } catch (error) {
    // The site can be deployed before the server has this.
    if (error instanceof ApiError && error.status === 501) return null;
    throw error;
  }
}

/** Every Pokémon in the Season's format with its picture, types and Point Value, sorted by name. */
export async function seasonMons(season: Season): Promise<DraftMon[]> {
  const entries = await api("GET /seasons/{season_id}/tier-list", {
    path: { season_id: season.id },
    token: await sessionToken(),
  });
  const species = new Map(listDraftableSpecies(getFormat(season.format_id)).map((s) => [s.id, s]));
  return entries.map((e) => ({
    id: e.species_id,
    name: e.name,
    sprite: species.get(e.species_id)?.sprite ?? e.species_id,
    types: species.get(e.species_id)?.types ?? [],
    species: species.get(e.species_id)?.species ?? e.species_id,
    points: e.points,
    teraPoints: e.tera_points,
    banned: e.banned,
  }));
}

// Working these out takes a few seconds, and they only change with the format or the League's bans.
let everyone: { key: string; facts: Promise<SearchFacts> } | undefined;

/** What the free agent search knows about these Pokémon. */
export async function monFacts(season: Season, mons: readonly DraftMon[]): Promise<SearchFacts> {
  const { battle_bans: bans } = season.settings;
  const key = JSON.stringify([season.format_id, bans]);
  if (everyone?.key !== key) {
    const format = getFormat(season.format_id);
    const draftable = new Set(listDraftableSpecies(format).map((s) => s.id));
    const species = format.species().filter((s) => draftable.has(s.id));
    everyone = { key, facts: searchFacts(format, species, bans) };
  }
  const { groups, mons: all } = await everyone.facts;
  return {
    groups,
    mons: Object.fromEntries(mons.flatMap(({ id }) => (all[id] ? [[id, all[id]]] : []))),
  };
}

export async function myBoards(season: Season): Promise<Board[]> {
  const boards: BoardAnswer[] = await api("GET /seasons/{season_id}/boards", {
    path: { season_id: season.id },
    token: await sessionToken(),
  });
  return boards.map((b) => ({ ...b, tera_captains: b.tera_captains ?? [] }));
}
