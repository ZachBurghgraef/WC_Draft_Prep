"use server";

import { refresh } from "next/cache";
import { act } from "@/lib/season/act";

// Each answers null, or what to tell the Coach.

async function change(method: string, seasonId: number): Promise<string | null> {
  const error = await act(method, `/seasons/${seasonId}/sign-up`);
  if (!error) refresh();
  return error;
}

export async function signUp(seasonId: number) {
  return change("PUT", seasonId);
}

export async function withdrawSignUp(seasonId: number) {
  return change("DELETE", seasonId);
}
