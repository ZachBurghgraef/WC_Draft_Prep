import { findSpecies, typeChart } from "@/lib/dex";
import { getFormat } from "@/lib/format";
import { SAMPLE_ROSTERS } from "./sample-rosters";
import { defensiveChart } from "./type-gaps";

/** The matchup the prep sheet shows: the default format and sample Rosters until Seasons exist. */
export function currentMatchup() {
  const format = getFormat();
  const { types, chart } = typeChart(format);
  const side = (names: readonly string[]) => {
    const species = findSpecies(format, names);
    return { species, typeRows: defensiveChart(species, types, chart) };
  };
  return { format, you: side(SAMPLE_ROSTERS.you), opponent: side(SAMPLE_ROSTERS.opponent) };
}
