"use server";

import { revalidatePath } from "next/cache";
import { act } from "@/lib/season/act";
import { replayId } from "@/lib/season/stats";
import type { MatchResult } from "@/lib/season/types";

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
  return change("POST", leagueId, `/seasons/${seasonId}/matches/${matchId}/replay`, {
    replay_id,
  });
}

/** Suggests a time, or agrees to it if the other Coach suggested the same one. */
export async function suggestTime(
  leagueId: number,
  seasonId: number,
  matchId: number,
  plays_at: string,
): Promise<string | null> {
  return change("PUT", leagueId, `/seasons/${seasonId}/matches/${matchId}/time`, { plays_at });
}

/** Suggests postponing, or agrees to it if the other Coach suggested it. */
export async function suggestPostponing(leagueId: number, seasonId: number, matchId: number) {
  return change("POST", leagueId, `/seasons/${seasonId}/matches/${matchId}/postpone`);
}

/** Turns the other Coach's suggestion down, or takes back your own. */
export async function dropOffer(leagueId: number, seasonId: number, matchId: number) {
  return change("DELETE", leagueId, `/seasons/${seasonId}/matches/${matchId}/offer`);
}

/** Says the signed-in Coach will be late or can't make it. */
export async function runningLate(leagueId: number, seasonId: number, matchId: number) {
  return change("POST", leagueId, `/seasons/${seasonId}/matches/${matchId}/late`);
}

/** An Admin postpones without the Coaches. */
export async function postpone(leagueId: number, seasonId: number, matchId: number) {
  return change("POST", leagueId, `/admin/seasons/${seasonId}/matches/${matchId}/postpone`);
}

/** An Admin's own word on a Match. The API checks they are one. */
export async function setResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
  result: Omit<MatchResult, "margin"> & { margin: number | null },
): Promise<string | null> {
  return change("PUT", leagueId, `/admin/seasons/${seasonId}/matches/${matchId}/result`, result);
}

export async function clearResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
): Promise<string | null> {
  return change("DELETE", leagueId, `/admin/seasons/${seasonId}/matches/${matchId}/result`);
}

async function change(
  method: "PUT" | "POST" | "DELETE",
  leagueId: number,
  path: string,
  body?: unknown,
): Promise<string | null> {
  const refused = await act(method, path, body);
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}
