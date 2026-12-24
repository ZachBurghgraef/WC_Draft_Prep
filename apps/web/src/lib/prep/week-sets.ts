import { useSyncExternalStore } from "react";

/** The moves chosen so far for each Pokémon's Set, by the Pokémon's name. */
export type WeekSets = Readonly<Record<string, readonly string[]>>;

export const MOVES_PER_SET = 4;

/**
 * The Sets with a move added to one Pokémon. A full Set only changes if `replacing` names one of
 * its moves, and a move is never in a Set twice.
 */
export function withMove(
  sets: WeekSets,
  pokemon: string,
  move: string,
  replacing?: string,
): WeekSets {
  const moves = sets[pokemon] ?? [];
  if (moves.includes(move)) return sets;
  if (replacing !== undefined && moves.includes(replacing)) {
    return { ...sets, [pokemon]: moves.map((m) => (m === replacing ? move : m)) };
  }
  return moves.length < MOVES_PER_SET ? { ...sets, [pokemon]: [...moves, move] } : sets;
}

export function withoutMove(sets: WeekSets, pokemon: string, move: string): WeekSets {
  return { ...sets, [pokemon]: (sets[pokemon] ?? []).filter((m) => m !== move) };
}

/** Reads saved Sets, or none if they are missing or damaged. */
export function parseSets(saved: string | null): WeekSets {
  try {
    const value: unknown = JSON.parse(saved ?? "{}");
    if (typeof value !== "object" || value === null || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value).flatMap(([pokemon, moves]: [string, unknown]) =>
        Array.isArray(moves)
          ? [[pokemon, moves.filter((m) => typeof m === "string").slice(0, MOVES_PER_SET)]]
          : [],
      ),
    );
  } catch {
    return {};
  }
}

/**
 * Saved in this browser until Seasons exist. A real matchup will have a week to save them under,
 * and a Coach to save them for.
 */
const KEY = "wcd-week-sets:sample";
const NONE: WeekSets = {};
const listeners = new Set<() => void>();
let current: WeekSets | undefined;

function read(): WeekSets {
  if (current) return current;
  try {
    current = parseSets(localStorage.getItem(KEY));
  } catch {
    // The browser blocks storage, so the Sets last until the page is reloaded.
    current = NONE;
  }
  return current;
}

function subscribe(listener: () => void) {
  const fromOtherTab = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    current = undefined;
    listener();
  };
  listeners.add(listener);
  window.addEventListener("storage", fromOtherTab);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", fromOtherTab);
  };
}

export function saveWeekSets(change: (sets: WeekSets) => WeekSets) {
  current = change(read());
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // As above.
  }
  listeners.forEach((listener) => {
    listener();
  });
}

export function useWeekSets(): WeekSets {
  return useSyncExternalStore(subscribe, read, () => NONE);
}
