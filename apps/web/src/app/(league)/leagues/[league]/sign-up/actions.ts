"use server";

import { refresh } from "next/cache";
import { act } from "@/lib/season/act";

// Each answers null, or what to tell the Coach.

async function change(method: string, poolId: number): Promise<string | null> {
  const error = await act(method, `/pools/${poolId}/join-request`);
  if (!error) refresh();
  return error;
}

export async function askToJoin(poolId: number) {
  return change("PUT", poolId);
}

export async function withdrawRequest(poolId: number) {
  return change("DELETE", poolId);
}
