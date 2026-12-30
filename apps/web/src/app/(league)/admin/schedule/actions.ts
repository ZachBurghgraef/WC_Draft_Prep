"use server";

import { revalidatePath } from "next/cache";
import { api } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { act, refusal } from "@/lib/season/act";
import type { Pairing, ScheduleBody } from "@/lib/season/schedule-draft";

/** Every Pool's round robin, a list for each week. Nothing is saved. */
export async function suggestRoundRobin(seasonId: number): Promise<Pairing[][] | string> {
  try {
    return await api("GET /admin/seasons/{season_id}/round-robin", {
      path: { season_id: seasonId },
      token: await sessionToken(),
    });
  } catch (err) {
    return refusal(err);
  }
}

/** Answers null, or what to tell the Admin. The API checks they are one. */
export async function saveSchedule(seasonId: number, body: ScheduleBody): Promise<string | null> {
  const refused = await act("PUT /admin/seasons/{season_id}/schedule", {
    path: { season_id: seasonId },
    body: body,
  });
  if (!refused) revalidatePath("/", "layout");
  return refused;
}
