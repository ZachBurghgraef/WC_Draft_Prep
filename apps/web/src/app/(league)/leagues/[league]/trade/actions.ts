"use server";

import { redirect } from "next/navigation";
import { act } from "@/lib/season/act";

/** Makes a Free Agent Trade and goes back to the league page, or answers why it was refused. */
export async function makeTrade(
  leagueId: number,
  poolId: number,
  drop: string,
  add: string,
): Promise<string | null> {
  const refused = await act("POST /pools/{pool_id}/trades", {
    path: { pool_id: poolId },
    body: { drop, add },
  });
  if (refused) return refused;
  redirect(`/leagues/${leagueId}`);
}
