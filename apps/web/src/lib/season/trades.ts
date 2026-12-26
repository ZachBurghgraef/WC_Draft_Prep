import type { Team } from "./teams";
import type { DraftMon, Season, Trades } from "./types";

/** Who has each Pokémon in a Pool, by species id. Everyone else is a Free Agent. */
export function takenIn(teams: readonly Team[], poolId: number): Map<string, string> {
  return new Map(
    teams
      .filter((team) => team.poolId === poolId)
      .flatMap((team) => team.picks.map((pick) => [pick.speciesId, team.coach])),
  );
}

/** The points a Coach gets back for dropping one of theirs: what they pay for it now. */
export function refund(mon: DraftMon, teraCaptains: readonly string[]): number {
  return (teraCaptains.includes(mon.id) ? mon.teraPoints : mon.points) ?? 0;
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
