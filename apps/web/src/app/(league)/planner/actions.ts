"use server";

import { refresh } from "next/cache";
import { api } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { getFormat, type FormatSpecies } from "@/lib/format";
import { keyMoves, type KeyMoves } from "@/lib/planner/key-moves";
import { act, refusal } from "@/lib/season/act";
import { currentSeason } from "@/lib/season/load";
import type { Board } from "@/lib/season/types";

export type Saved = { board: Board; error?: never } | { board?: never; error: string };

export async function saveBoard(
  seasonId: number,
  boardId: number | null,
  name: string,
  species: string[],
  teraCaptains: string[],
): Promise<Saved> {
  try {
    const board = await api<Board>(
      `/seasons/${seasonId}/boards${boardId === null ? "" : `/${boardId}`}`,
      {
        method: boardId === null ? "POST" : "PUT",
        token: await sessionToken(),
        body: { name, species, tera_captains: teraCaptains },
      },
    );
    refresh();
    return { board };
  } catch (err) {
    return { error: refusal(err) };
  }
}

export async function deleteBoard(seasonId: number, boardId: number): Promise<string | null> {
  const error = await act("DELETE", `/seasons/${seasonId}/boards/${boardId}`);
  if (!error) refresh();
  return error;
}

export type Facts = {
  first: FormatSpecies["baseStats"];
  second: FormatSpecies["baseStats"];
  moves: KeyMoves[];
};

/** What the planner's comparison needs beyond the Tier List: base stats and key moves. */
export async function compareFacts(firstId: string, secondId: string): Promise<Facts | null> {
  const format = getFormat((await currentSeason())?.format_id);
  const find = (id: string) => format.species().find((s) => s.id === id);
  const [first, second] = [find(firstId), find(secondId)];
  if (!first || !second) return null;
  return {
    first: format.battleForm(first).baseStats,
    second: format.battleForm(second).baseStats,
    moves: await keyMoves(format, first, second),
  };
}
