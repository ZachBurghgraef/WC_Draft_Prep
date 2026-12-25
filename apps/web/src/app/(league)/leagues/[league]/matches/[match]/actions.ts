"use server";

import { revalidatePath } from "next/cache";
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
  const refused = await act("POST", `/seasons/${seasonId}/matches/${matchId}/replay`, {
    replay_id,
  });
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}
