/**
 * The Win Bar's estimate (M9), from the shared game state in `.scratch/player-skill/spec.md`: total
 * health and 1v1s won. Not built yet.
 *
 * It's written once, here, because it needs `@smogon/calc`. Live, it runs in the spectator's
 * browser. After the Match the server runs the same code for stats, so the numbers can't disagree.
 */

import type { StatId } from "@/lib/format";

export type AssumedPokemon = {
  speciesId: string;
  hpPercent: number;
  status: string | null;
  boosts: Readonly<Partial<Record<StatId, number>>>;
  /**
   * The Set to calculate with. Live, that is what has been revealed plus a likely Set from OU usage,
   * never the real one: a bar that moved because of a hidden item would give it away.
   */
  set: {
    moves: readonly string[];
    item: string | null;
    ability: string | null;
    teraType: string | null;
  };
};

export type GameState = {
  turn: number;
  p1: readonly AssumedPokemon[];
  p2: readonly AssumedPokemon[];
};

/** From 0 to 1. The other side's chance is what's left. */
export function p1WinChance(_state: GameState): number {
  throw new Error("The win bar: not built yet (M9).");
}
