import "server-only";
import { cache } from "react";
import { getFormat } from "@/lib/format";
import { currentSeason, seasonTeamsSoFar } from "@/lib/season/load";
import { opponentsOf, type Team } from "@/lib/season/teams";
import type { Side } from "@/components/team-label";
import {
  rosterNames,
  SAMPLE_MATCHUP,
  sampleOpponent,
  sampleTeras,
  teraOptions,
  type Rosters,
  type TeraOptions,
} from "./matchup";

export type PrepMatchup = {
  rosters: Rosters;
  teras: Record<Side, TeraOptions>;
  /** Names this matchup wherever the browser saves something for it. */
  key: string;
  /**
   * The two teams and everyone else to prepare for, or null while both Rosters are samples. The
   * opponent alone is a sample, and null here, until another Coach has drafted someone.
   */
  teams: { mine: Team; opponent: Team | null; opponents: Team[] } | null;
};

/**
 * The matchup the prep sheet shows: the signed-in Coach's Roster against the opponent whose Coach
 * Slot is in the page's address. There is no Schedule yet, so without one it's the first opponent.
 * Picks count as soon as they are made, so the page fills up during the Draft.
 */
export const loadMatchup = cache(async (vs?: string): Promise<PrepMatchup> => {
  const season = await currentSeason();
  const teams = season ? await seasonTeamsSoFar(season) : [];
  const mine = teams.find((team) => team.slotId === season?.my_slot_id);
  const opponents = mine ? opponentsOf(teams, mine) : [];
  const opponent = opponents.find((team) => String(team.slotId) === vs) ?? opponents[0] ?? null;
  if (!season || !mine) {
    return {
      rosters: SAMPLE_MATCHUP,
      teras: {
        you: sampleTeras(SAMPLE_MATCHUP.you),
        opponent: sampleTeras(SAMPLE_MATCHUP.opponent),
      },
      key: "sample",
      teams: null,
    };
  }
  const format = getFormat(season.format_id);
  const allowed = season.settings.tera_captains;
  const theirs = opponent ? rosterNames(format, opponent) : sampleOpponent(format);
  return {
    rosters: {
      formatId: season.format_id,
      you: rosterNames(format, mine),
      opponent: theirs,
    },
    teras: {
      you: teraOptions(format, mine, allowed),
      opponent: opponent ? teraOptions(format, opponent, allowed) : sampleTeras(theirs),
    },
    key: `${season.id}:${mine.slotId}:${opponent?.slotId ?? "sample"}`,
    teams: { mine, opponent, opponents },
  };
});

/** One value from the page's address. */
export const oneParam = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;
