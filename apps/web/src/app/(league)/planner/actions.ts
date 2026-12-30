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
    const body = { name, species, tera_captains: teraCaptains };
    const token = await sessionToken();
    const path = { season_id: seasonId };
    const board =
      boardId === null
        ? await api("POST /seasons/{season_id}/boards", { path, body, token })
        : await api("PUT /seasons/{season_id}/boards/{board_id}", {
            path: { ...path, board_id: boardId },
            body,
            token,
          });
    refresh();
    return { board };
  } catch (err) {
    return { error: refusal(err) };
  }
}

export async function deleteBoard(seasonId: number, boardId: number): Promise<string | null> {
  const error = await act("DELETE /seasons/{season_id}/boards/{board_id}", {
    path: { season_id: seasonId, board_id: boardId },
  });
  if (!error) refresh();
  return error;
}
