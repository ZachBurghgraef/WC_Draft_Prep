import "server-only";
import { api } from "@/lib/access/api";
import { requireCoach, sessionToken } from "@/lib/access/session";
import { listDraftableSpecies } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import type { Board, DraftMon, Season, TierEntry } from "./types";

/** The current Season of the signed-in Coach's League, or null before there is one. */
export async function currentSeason(): Promise<Season | null> {
  const coach = await requireCoach();
  const league = coach.slots[0]?.league_id; // one League per site (core spec)
  if (league === undefined) return null;
  return api<Season | null>(`/leagues/${league}/season`, { token: await sessionToken() });
}

/** Every Pokémon in the Season's format with its picture, types and Point Value, sorted by name. */
export async function seasonMons(season: Season): Promise<DraftMon[]> {
  const entries = await api<TierEntry[]>(`/seasons/${season.id}/tier-list`, {
    token: await sessionToken(),
  });
  const species = new Map(listDraftableSpecies(getFormat(season.format_id)).map((s) => [s.id, s]));
  return entries.map((e) => ({
    id: e.species_id,
    name: e.name,
    sprite: species.get(e.species_id)?.sprite ?? e.species_id,
    types: species.get(e.species_id)?.types ?? [],
    points: e.points,
    teraPoints: e.tera_points,
    banned: e.banned,
  }));
}

export async function myBoards(season: Season): Promise<Board[]> {
  return api<Board[]>(`/seasons/${season.id}/boards`, { token: await sessionToken() });
}
