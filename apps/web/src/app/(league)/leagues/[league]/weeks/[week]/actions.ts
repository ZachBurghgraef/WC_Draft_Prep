"use server";

import { revalidatePath } from "next/cache";
import { act } from "@/lib/season/act";
import type { TimeRange } from "@/lib/season/types";

/** Says when the signed-in Coach is free that week. No times: not at all. */
export async function enterAvailability(
  leagueId: number,
  seasonId: number,
  week: number,
  times: TimeRange[],
): Promise<string | null> {
  const refused = await act("PUT /seasons/{season_id}/weeks/{number}/availability", {
    path: { season_id: seasonId, number: week },
    body: { times },
  });
  if (!refused) revalidatePath(`/leagues/${leagueId}`, "layout");
  return refused;
}
