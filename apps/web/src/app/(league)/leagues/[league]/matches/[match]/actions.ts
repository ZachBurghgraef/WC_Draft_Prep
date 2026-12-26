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
  const refused = await act("POST", `/seasons/${seasonId}/matches/${matchId}/replay`, {
    replay_id,
  });
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}

/** An Admin's own word on a Match. The API checks they are one. */
export async function setResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
  result: Omit<MatchResult, "margin"> & { margin: number | null },
): Promise<string | null> {
  return decide("PUT", leagueId, seasonId, matchId, result);
}

export async function clearResult(
  leagueId: number,
  seasonId: number,
  matchId: number,
): Promise<string | null> {
  return decide("DELETE", leagueId, seasonId, matchId);
}

async function decide(
  method: "PUT" | "DELETE",
  leagueId: number,
  seasonId: number,
  matchId: number,
  body?: unknown,
): Promise<string | null> {
  const refused = await act(method, `/admin/seasons/${seasonId}/matches/${matchId}/result`, body);
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}
