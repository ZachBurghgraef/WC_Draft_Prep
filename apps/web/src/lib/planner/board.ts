import type { Roster } from "@/lib/season/draft-rules";
import type { Board, DraftMon } from "@/lib/season/types";

/** What's on a saved board, in order. A Pokémon that left the format is dropped. */
export function boardRoster(
  board: Pick<Board, "species" | "tera_captains"> | undefined,
  mons: readonly DraftMon[],
): Roster {
  const byId = new Map(mons.map((m) => [m.id, m]));
  const found = (board?.species ?? []).flatMap((id) => byId.get(id) ?? []);
  return {
    mons: found,
    captains: (board?.tera_captains ?? []).filter((id) => found.some((m) => m.id === id)),
  };
}
