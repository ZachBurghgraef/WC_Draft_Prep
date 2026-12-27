"use server";

import { refresh } from "next/cache";
import { api } from "@/lib/access/api";
import { sessionToken } from "@/lib/access/session";
import { act, refusal } from "@/lib/season/act";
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
