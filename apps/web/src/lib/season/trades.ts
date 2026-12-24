import type { Team } from "./teams";
import type { DraftMon, Season, Trades } from "./types";

/** Who a Coach could draft, dearest first. */
export function byPrice(mons: readonly DraftMon[]): DraftMon[] {
  return mons
    .filter((m) => m.points !== null && !m.banned)
    .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name));
}

/** The Free Agents of a Pool: draftable, and on none of its Rosters. */
export function freeAgents(
  mons: readonly DraftMon[],
  teams: readonly Team[],
  poolId: number,
): DraftMon[] {
  const taken = new Set(
    teams.filter((t) => t.poolId === poolId).flatMap((t) => t.picks.map((p) => p.speciesId)),
  );
  return byPrice(mons).filter((m) => !taken.has(m.id));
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
