"use server";

import { revalidatePath } from "next/cache";
import type { ApiRequest, Route } from "@/lib/access/api-routes";
import { act } from "@/lib/season/act";
import { replayId } from "@/lib/season/stats";

/** Decides a Match with a replay from the main Showdown site, or answers why not. */
export async function addReplay(
  leagueId: number,
  seasonId: number,
  matchId: number,
  link: string,
): Promise<string | null> {
  const replay_id = replayId(link);
  if (!replay_id) {
    return "That isn't a replay link. They look like replay.pokemonshowdown.com/gen9draft-1234567.";
  }
  return change(leagueId, "POST /seasons/{season_id}/matches/{match_id}/replay", {
    path: { season_id: seasonId, match_id: matchId },
    body: {
      replay_id,
    },
  });
}

/** Suggests a time, or agrees to it if the other Coach suggested the same one. */
export async function suggestTime(
  leagueId: number,
  seasonId: number,
  matchId: number,
  plays_at: string,
): Promise<string | null> {
  return change(leagueId, "PUT /seasons/{season_id}/matches/{match_id}/time", {
    path: { season_id: seasonId, match_id: matchId },
    body: { plays_at },
  });
}

/** Suggests postponing, or agrees to it if the other Coach suggested it. */
export async function suggestPostponing(leagueId: number, seasonId: number, matchId: number) {
  return change(leagueId, "POST /seasons/{season_id}/matches/{match_id}/postpone", {
    path: { season_id: seasonId, match_id: matchId },
  });
}

/** Turns the other Coach's suggestion down, or takes back your own. */
export async function dropOffer(leagueId: number, seasonId: number, matchId: number) {
  return change(leagueId, "DELETE /seasons/{season_id}/matches/{match_id}/offer", {
    path: { season_id: seasonId, match_id: matchId },
  });
}

/** Says the signed-in Coach will be late or can't make it. */
export async function runningLate(leagueId: number, seasonId: number, matchId: number) {
  return change(leagueId, "POST /seasons/{season_id}/matches/{match_id}/late", {
    path: { season_id: seasonId, match_id: matchId },
  });
}

/** An Admin postpones without the Coaches. */
export async function postpone(leagueId: number, seasonId: number, matchId: number) {
  return change(leagueId, "POST /admin/seasons/{season_id}/matches/{match_id}/postpone", {
    path: { season_id: seasonId, match_id: matchId },
  });
}

/** An Admin's own word on a Match. The API checks they are one. */
export async function setResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
  result: ApiRequest<"PUT /admin/seasons/{season_id}/matches/{match_id}/result">["body"],
): Promise<string | null> {
  return change(leagueId, "PUT /admin/seasons/{season_id}/matches/{match_id}/result", {
    path: { season_id: seasonId, match_id: matchId },
    body: result,
  });
}

export async function clearResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
): Promise<string | null> {
  return change(leagueId, "DELETE /admin/seasons/{season_id}/matches/{match_id}/result", {
    path: { season_id: seasonId, match_id: matchId },
  });
}

async function change<R extends Route>(
  leagueId: number,
  route: R,
  request: ApiRequest<R>,
): Promise<string | null> {
  const refused = await act(route, request);
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}
