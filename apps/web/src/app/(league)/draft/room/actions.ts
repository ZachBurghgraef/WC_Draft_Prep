"use server";

import { act } from "@/lib/season/act";

// Each answers null, or what to tell the person. The open draft room hears about the change by
// itself, so there's nothing to refresh. The API checks whose turn it is and who is an Admin.

export async function makePick(
  poolId: number,
  speciesId: string,
  teraCaptain: boolean,
): Promise<string | null> {
  return act("POST", `/pools/${poolId}/draft/picks`, {
    species_id: speciesId,
    tera_captain: teraCaptain,
  });
}

export async function nameTeraCaptains(poolId: number, species: string[]): Promise<string | null> {
  return act("PUT", `/pools/${poolId}/tera-captains`, { species_ids: species });
}

export type DraftStep = "start" | "pause" | "resume" | "undo" | "finish";

export async function runDraft(poolId: number, step: DraftStep): Promise<string | null> {
  return act("POST", `/admin/pools/${poolId}/draft/${step}`);
}
