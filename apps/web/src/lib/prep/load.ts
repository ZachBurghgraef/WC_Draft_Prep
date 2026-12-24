import "server-only";
import { cache } from "react";
import { getFormat } from "@/lib/format";
import { currentSeason, seasonTeams } from "@/lib/season/load";
import { opponentsOf, type Team } from "@/lib/season/teams";
import type { Side } from "@/components/team-label";
import {
  rosterNames,
  SAMPLE_MATCHUP,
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
  /** The two teams and everyone else to prepare for, or null while the Rosters are samples. */
  teams: { mine: Team; opponent: Team; opponents: Team[] } | null;
};

/**
 * The matchup the prep sheet shows: the signed-in Coach's Roster against the opponent whose Coach
 * Slot is in the page's address. There is no Schedule yet, so without one it's the first opponent.
 */
export const loadMatchup = cache(async (vs?: string): Promise<PrepMatchup> => {
  const season = await currentSeason();
  const teams = season ? await seasonTeams(season) : [];
  const mine = teams.find((team) => team.slotId === season?.my_slot_id);
  const opponents = mine ? opponentsOf(teams, mine) : [];
  const opponent = opponents.find((team) => String(team.slotId) === vs) ?? opponents[0];
  if (!season || !mine || !opponent) {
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
  return {
    rosters: {
      formatId: season.format_id,
      you: rosterNames(format, mine),
      opponent: rosterNames(format, opponent),
    },
    teras: {
      you: teraOptions(format, mine, allowed),
      opponent: teraOptions(format, opponent, allowed),
    },
    key: `${season.id}:${mine.slotId}:${opponent.slotId}`,
    teams: { mine, opponent, opponents },
  };
});

/** One value from the page's address. */
export const oneParam = (value: string | string[] | undefined) =>
  Array.isArray(value) ? value[0] : value;
