"use server";

import { refresh } from "next/cache";
import { act } from "@/lib/season/act";

// Each answers null, or what to tell the Coach.

async function change(
  route: "PUT /seasons/{season_id}/sign-up" | "DELETE /seasons/{season_id}/sign-up",
  season_id: number,
): Promise<string | null> {
  const error = await act(route, { path: { season_id } });
  if (!error) refresh();
  return error;
}

export async function signUp(seasonId: number) {
  return change("PUT /seasons/{season_id}/sign-up", seasonId);
}

export async function withdrawSignUp(seasonId: number) {
  return change("DELETE /seasons/{season_id}/sign-up", seasonId);
}
