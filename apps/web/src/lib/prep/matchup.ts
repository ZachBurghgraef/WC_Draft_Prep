import { findSpecies } from "@/lib/dex";
import { getFormat, type FormatSpecies, type GameFormat } from "@/lib/format";
import type { Team } from "@/lib/season/teams";
import { SAMPLE_ROSTERS } from "./sample-rosters";
import { TERAS_PER_TEAM } from "./tera";
import { defensiveChart, type TypeRow } from "./type-gaps";

/** What identifies a matchup, in plain values so that work on it can be cached. */
/** The two sides of a matchup. */
export type Side = "you" | "opponent";

export type Rosters = {
  formatId: string;
  /** Pokémon names. */
  you: readonly string[];
  opponent: readonly string[];
};

/** Who on a Roster can Terastallize, and how many of them at once. */
export type TeraOptions = {
  /** The Tera Captains, or the whole Roster until they are named. */
  names: readonly string[];
  /** Whether `names` are the Coach's Tera Captains. */
  captains: boolean;
  rows: number;
};

export type MatchupSide = { species: readonly FormatSpecies[]; typeRows: readonly TypeRow[] };

/** Both Rosters with their data, as the prep sheet uses them. */
export function matchupOf({ formatId, you, opponent }: Rosters): {
  format: GameFormat;
  you: MatchupSide;
  opponent: MatchupSide;
} {
  const format = getFormat(formatId);
  const side = (names: readonly string[]) => {
    const species = findSpecies(format, names);
    return { species, typeRows: defensiveChart(format, species) };
  };
  return { format, you: side(you), opponent: side(opponent) };
}

/** Shown until the Coach has drafted someone. */
export const SAMPLE_MATCHUP: Rosters = { formatId: getFormat().id, ...SAMPLE_ROSTERS };

export const sampleTeras = (names: readonly string[]): TeraOptions => ({
  names,
  captains: false,
  rows: TERAS_PER_TEAM,
});

/** The sample opponent, for a Coach who has a team before anyone else does. */
export function sampleOpponent(format: GameFormat): string[] {
  const names = new Set(format.species().map((s) => s.name));
  return SAMPLE_ROSTERS.opponent.filter((name) => names.has(name));
}

/** A drafted Roster as Pokémon names. */
export function rosterNames(format: GameFormat, team: Team): string[] {
  return namesOf(
    format,
    team.picks.map((pick) => pick.speciesId),
  );
}

/** Who on a drafted team can Terastallize. The Season's rules say how many Tera Captains it gets. */
export function teraOptions(format: GameFormat, team: Team, allowed: number): TeraOptions {
  const captains = namesOf(format, team.teraCaptains);
  if (captains.length > 0) return { names: captains, captains: true, rows: captains.length };
  const names = rosterNames(format, team);
  return { names, captains: false, rows: Math.min(allowed, names.length) };
}

function namesOf(format: GameFormat, ids: readonly string[]): string[] {
  const names = new Map(format.species().map((s) => [s.id, s.name]));
  return ids.map((id) => {
    const name = names.get(id);
    if (name === undefined) throw new Error(`Unknown Pokémon ${id}`);
    return name;
  });
}
