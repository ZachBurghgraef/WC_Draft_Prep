"use server";

import { refresh } from "next/cache";
import { api } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { act, refusal } from "@/lib/season/act";
import type { SeasonSettings } from "@/lib/season/types";

// Every action answers null, or what to tell the Admin. The API checks they are one.

async function change(method: string, path: string, body?: unknown): Promise<string | null> {
  const error = await act(method, `/admin${path}`, body);
  if (!error) refresh();
  return error;
}

export async function createSeason(leagueId: number, name: string) {
  return change("POST", `/leagues/${leagueId}/seasons`, { name });
}

export async function saveSettings(seasonId: number, name: string, settings: SeasonSettings) {
  return change("PUT", `/seasons/${seasonId}`, { name, settings });
}

export async function setTierEntry(
  seasonId: number,
  speciesId: string,
  points: number | null,
  teraPoints: number | null,
  banned: boolean,
) {
  return change("PUT", `/seasons/${seasonId}/tier-list/${encodeURIComponent(speciesId)}`, {
    points,
    tera_points: teraPoints,
    banned,
  });
}

export async function importTierList(
  seasonId: number,
  text: string,
  source: string,
): Promise<{ error: string | null; problems: string[] }> {
  try {
    const { problems } = await api<{ problems: string[] }>(
      `/admin/seasons/${seasonId}/tier-list/import`,
      { method: "POST", token: await sessionToken(), body: { text, source } },
    );
    if (problems.length === 0) refresh();
    return { error: null, problems };
  } catch (err) {
    return { error: refusal(err), problems: [] };
  }
}

export async function resetTierList(seasonId: number) {
  return change("POST", `/seasons/${seasonId}/tier-list/reset`);
}

export async function addPool(seasonId: number, name: string) {
  return change("POST", `/seasons/${seasonId}/pools`, { name });
}

export async function savePool(poolId: number, name: string, draftAt: string | null) {
  return change("PUT", `/pools/${poolId}`, { name, draft_at: draftAt });
}

export async function removePool(poolId: number) {
  return change("DELETE", `/pools/${poolId}`);
}

export async function setOrder(poolId: number, slotIds: number[]) {
  return change("PUT", `/pools/${poolId}/order`, { slot_ids: slotIds });
}

export async function answerRequest(poolId: number, slotId: number, answer: "approve" | "decline") {
  return change("POST", `/pools/${poolId}/join-requests/${slotId}/${answer}`);
}

export async function shuffleOrder(poolId: number) {
  return change("POST", `/pools/${poolId}/shuffle`);
}
