/**
 * A game format: which generation's data a Season plays with, and the battle shape.
 *
 * Formats are data on a Season, never hard-coded (core spec). Code that needs Pokémon data
 * takes a `GameFormat` instead of reaching for a generation itself, so tests can pass a small
 * fake (see `src/test/fake-format.ts`) and new formats plug in without touching callers.
 */

export type GameType = "singles" | "doubles";

export type StatId = "hp" | "atk" | "def" | "spa" | "spd" | "spe";

/** The slice of a Showdown species the site uses. */
export type FormatSpecies = {
  id: string;
  name: string;
  num: number;
  types: readonly string[];
  baseStats: Readonly<Record<StatId, number>>;
  abilities: readonly string[];
  evos: readonly string[];
  prevo: string | null;
  /** Showdown's tier label, e.g. "OU", "Illegal". */
  tier: string;
  /** Showdown's non-standard flag ("Past", "Future", "CAP", …), or null if standard. */
  isNonstandard: string | null;
};

/** An attacking type and its damage multipliers against each defending type. */
export type FormatType = {
  id: string;
  name: string;
  /** effectiveness[defendingType] = multiplier; missing means 1. */
  effectiveness: Readonly<Record<string, number>>;
};

export type FormatMove = {
  name: string;
  /** One plain sentence on what it does. */
  description: string;
};

export type GameFormat = {
  /** Stable id, e.g. "gen9-singles-6v6". */
  id: string;
  /** Display name. */
  name: string;
  /** Pokémon generation the data comes from. */
  gen: number;
  gameType: GameType;
  /** Pokémon brought to each battle. */
  teamSize: number;
  species(): readonly FormatSpecies[];
  types(): readonly FormatType[];
  /** A move by name, or undefined if this format doesn't have it. */
  move(name: string): FormatMove | undefined;
  /** Whether a species can have a move in this format, moves from its earlier stages included. */
  learns(species: string, move: string): Promise<boolean>;
  /** A stat as this generation works it out, at level 100 with the best IVs. */
  calcStat(stat: StatId, base: number, evs: number, nature?: string): number;
};
