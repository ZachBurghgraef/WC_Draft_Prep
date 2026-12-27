"use server";

import { refresh } from "next/cache";
import { api } from "@/lib/access/api";
import type { ApiRequest, Route } from "@/lib/access/api-routes";
import { sessionToken } from "@/lib/access/session";
import { act, refusal } from "@/lib/season/act";
import type { SeasonSettings } from "@/lib/season/types";

// Every action answers null, or what to tell the Admin. The API checks they are one.

async function change<R extends Route>(route: R, request: ApiRequest<R>): Promise<string | null> {
  const error = await act(route, request);
  if (!error) refresh();
  return error;
}

export async function createSeason(leagueId: number, name: string) {
  return change("POST /admin/leagues/{league_id}/seasons", {
    path: { league_id: leagueId },
    body: { name },
  });
}

export async function saveSettings(seasonId: number, name: string, settings: SeasonSettings) {
  return change("PUT /admin/seasons/{season_id}", {
    path: { season_id: seasonId },
    body: { name, settings },
  });
}

export async function setTierEntry(
  seasonId: number,
  speciesId: string,
  points: number | null,
  teraPoints: number | null,
  banned: boolean,
) {
  return change("PUT /admin/seasons/{season_id}/tier-list/{species_id}", {
    path: { season_id: seasonId, species_id: speciesId },
    body: {
      points,
      tera_points: teraPoints,
      banned,
    },
  });
}

export async function importTierList(
  seasonId: number,
  text: string,
  source: string,
): Promise<{ error: string | null; problems: string[] }> {
  try {
    const { problems } = await api("POST /admin/seasons/{season_id}/tier-list/import", {
      path: { season_id: seasonId },
      token: await sessionToken(),
      body: { text, source },
    });
    if (problems.length === 0) refresh();
    return { error: null, problems };
  } catch (err) {
    return { error: refusal(err), problems: [] };
  }
}

export async function resetTierList(seasonId: number) {
  return change("POST /admin/seasons/{season_id}/tier-list/reset", {
    path: { season_id: seasonId },
  });
}

export async function addPool(seasonId: number, name: string) {
  return change("POST /admin/seasons/{season_id}/pools", {
    path: { season_id: seasonId },
    body: { name },
  });
}

export async function savePool(poolId: number, name: string, draftAt: string | null) {
  return change("PUT /admin/pools/{pool_id}", {
    path: { pool_id: poolId },
    body: { name, draft_at: draftAt },
  });
}

export async function removePool(poolId: number) {
  return change("DELETE /admin/pools/{pool_id}", { path: { pool_id: poolId } });
}

export async function setOrder(poolId: number, slotIds: number[]) {
  return change("PUT /admin/pools/{pool_id}/order", {
    path: { pool_id: poolId },
    body: { slot_ids: slotIds },
  });
}

export async function declineSignUp(seasonId: number, slotId: number) {
  return change("DELETE /admin/seasons/{season_id}/sign-ups/{slot_id}", {
    path: { season_id: seasonId, slot_id: slotId },
  });
}

export async function shuffleOrder(poolId: number) {
  return change("POST /admin/pools/{pool_id}/shuffle", { path: { pool_id: poolId } });
}
