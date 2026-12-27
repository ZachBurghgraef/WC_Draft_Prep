"use server";

import { requireCoach } from "@/lib/access/session";
import { getFormat } from "@/lib/format";
import { keyMoves, type KeyMoves } from "@/lib/planner/key-moves";

/** The key moves two Pokémon get, by id. Null if the format doesn't have one of them. */
export async function compareMoves(
  formatId: string,
  firstId: string,
  secondId: string,
): Promise<KeyMoves[] | null> {
  await requireCoach();
  const format = getFormat(formatId);
  const find = (id: string) => format.species().find((s) => s.id === id);
  const [first, second] = [find(firstId), find(secondId)];
  return first && second ? keyMoves(format, first, second) : null;
}
