import type { Team } from "./teams";
import type { Season, Trades } from "./types";

/** Who has each Pokémon in a Pool, by species id, once every trade has started. Everyone else is a
 * Free Agent. */
export function takenIn(teams: readonly Team[], poolId: number): Map<string, string> {
  return new Map(
    teams
      .filter((team) => team.poolId === poolId)
      .flatMap((team) => team.upcoming.picks.map((pick) => [pick.speciesId, team.coach])),
  );
}

/** Who joins a Roster when the next week starts, by species id. */
export function joiningNextWeek({ picks, upcoming }: Team): string[] {
  const here = new Set(picks.map((p) => p.speciesId));
  return upcoming.picks.map((p) => p.speciesId).filter((id) => !here.has(id));
}

/** How many Free Agent Trades the signed-in Coach can still make. 0 once they have closed. */
export function tradesLeft(season: Season, { open, trades }: Trades): number {
  const made = trades.filter((t) => t.slot_id === season.my_slot_id).length;
  return open ? Math.max(0, season.settings.free_agent_trades - made) : 0;
}

/** "2027-02-14" as "February 14". It's a day in the League's time zone, so no zone applies. */
export function dayText(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}
