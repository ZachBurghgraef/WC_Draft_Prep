import type { MatchAlert, PoolStandings, ScheduledMatch, Season, Week } from "./types";

/** The week the league page opens on: the one we're in, or the first before the Season begins. */
export function weekToShow(weeks: readonly Week[]): Week | undefined {
  return weeks.find((week) => week.current) ?? weeks[0];
}

/** The weeks with a Match nobody has decided, and only those Matches. */
export function stillToPlay(weeks: readonly Week[]): Week[] {
  return weeks
    .map((week) => ({ ...week, matches: week.matches.filter((match) => !match.result) }))
    .filter((week) => week.matches.length > 0);
}

/** A week's Matches: the Coach's own first, then those with someone from their Pool. */
export function yoursFirst(season: Season, matches: readonly ScheduledMatch[]): ScheduledMatch[] {
  const pool = season.pools.find((p) => p.id === season.my_pool_id);
  const poolmates = new Set(pool?.order.map((c) => c.slot_id));
  const nearness = ({ slot_a_id: a, slot_b_id: b }: ScheduledMatch) =>
    a === season.my_slot_id || b === season.my_slot_id
      ? 0
      : poolmates.has(a) || poolmates.has(b)
        ? 1
        : 2;
  return matches.toSorted((a, b) => nearness(a) - nearness(b));
}

/** Every Pool's table, the Coach's own Pool first. */
export function yourPoolFirst(season: Season, tables: readonly PoolStandings[]): PoolStandings[] {
  const mine = (table: PoolStandings) => Number(table.pool_id === season.my_pool_id);
  return tables.toSorted((a, b) => mine(b) - mine(a));
}

/** Whether a Match can be played and changed. One that was postponed into a hidden week can. */
export function isOpen(week: Week, match: ScheduledMatch): boolean {
  return !week.hidden || match.postponements > 0;
}

/** Whether the two Coaches can still postpone: before the week's deadline, with a week to go to. */
export function canPostpone(weeks: readonly Week[], week: Week, now: Date): boolean {
  return new Date(week.deadline) > now && weeks.some((w) => w.number > week.number);
}

/** What a Coach is called, by Coach Slot. */
export function coachNames(season: Season): Map<number, string> {
  return new Map(
    season.pools.flatMap((pool) =>
      pool.order.map((c): [number, string] => [c.slot_id, c.coach_name ?? c.label]),
    ),
  );
}

/** How a decided Match went, such as "Ash beat Gary by 3". null while it's undecided. */
export function outcome(match: ScheduledMatch, name: (slot: number) => string): string | null {
  const { result, slot_a_id: a, slot_b_id: b } = match;
  if (!result) return null;
  if (result.winner_slot_id === null) return `${name(a)} and ${name(b)} both forfeited`;
  const winner = result.winner_slot_id;
  const loser = winner === a ? b : a;
  return result.result === "forfeit"
    ? `${name(winner)} won, ${name(loser)} forfeited`
    : `${name(winner)} beat ${name(loser)} by ${result.margin}`;
}

/** Why an Admin should look at a Match, in a sentence. */
export function alertText(alert: MatchAlert, name: (slot: number) => string): string {
  const who = alert.slot_ids.map(name).join(" and ");
  return {
    "no-show": `${who} didn't log in to the battle server for the match, or say they'd be late.`,
    "may-force-forfeit":
      "It was postponed more than twice, or the deadline passed with no time agreed. You can forfeit it.",
    "unplayed-after-catch-up": "The season's last week is over and it still wasn't played.",
  }[alert.kind];
}

/** A Differential with its sign: "+4", "0", "−3". */
export function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
}
