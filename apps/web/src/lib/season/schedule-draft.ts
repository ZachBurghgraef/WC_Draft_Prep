import type { Week } from "./types";

// The Schedule while an Admin is changing it, before it's saved.

export interface DraftMatch {
  /** null for one that isn't saved yet. */
  id: number | null;
  /** null until a Coach is chosen. */
  a: number | null;
  b: number | null;
  /** It has a result, so it can move to another week but not change or go. */
  decided: boolean;
}

export interface DraftWeek {
  kind: Week["kind"];
  startsOn: string;
  matches: DraftMatch[];
}

export interface Pairing {
  slot_a_id: number;
  slot_b_id: number;
}

/** What `PUT /admin/seasons/{id}/schedule` takes. */
export interface ScheduleBody {
  weeks: {
    kind: Week["kind"];
    starts_on: string;
    matches: (Pairing & { match_id: number | null })[];
  }[];
}

export const NEW_MATCH: DraftMatch = { id: null, a: null, b: null, decided: false };

export function draftOf(weeks: readonly Week[]): DraftWeek[] {
  return weeks.map((week) => ({
    kind: week.kind,
    startsOn: week.starts_on,
    matches: week.matches.map((m) => ({
      id: m.id,
      a: m.slot_a_id,
      b: m.slot_b_id,
      decided: m.result !== null,
    })),
  }));
}

/** "2027-01-04" and 7 as "2027-01-11". */
export function daysAfter(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Everyone meets everyone, a week apart, with a Catch-up Week at the end. */
export function fromRoundRobin(rounds: readonly Pairing[][], firstDay: string): DraftWeek[] {
  const weeks = rounds.map((round, i): DraftWeek => ({
    kind: "regular",
    startsOn: daysAfter(firstDay, 7 * i),
    matches: round.map((p) => ({ ...NEW_MATCH, a: p.slot_a_id, b: p.slot_b_id })),
  }));
  return [
    ...weeks,
    { kind: "catch-up", startsOn: daysAfter(firstDay, 7 * weeks.length), matches: [] },
  ];
}

/** One more week at the end, or before the Catch-up Week, which moves back to make room. */
export function withAnotherWeek(weeks: readonly DraftWeek[], firstDay: string): DraftWeek[] {
  const last = weeks.at(-1);
  const added = (startsOn: string): DraftWeek => ({ kind: "regular", startsOn, matches: [] });
  if (!last) return [added(firstDay)];
  if (last.kind !== "catch-up") return [...weeks, added(daysAfter(last.startsOn, 7))];
  return [
    ...weeks.slice(0, -1),
    added(last.startsOn),
    { ...last, startsOn: daysAfter(last.startsOn, 7) },
  ];
}

/** What to send, or why it can't be saved yet. */
export function scheduleBody(weeks: readonly DraftWeek[]): ScheduleBody | string {
  const body: ScheduleBody = { weeks: [] };
  for (const [i, week] of weeks.entries()) {
    if (!week.startsOn) return `Week ${i + 1} needs a first day.`;
    const matches = [];
    for (const { id, a, b } of week.matches) {
      if (a === null || b === null) return `Choose both coaches for every match in week ${i + 1}.`;
      matches.push({ match_id: id, slot_a_id: a, slot_b_id: b });
    }
    body.weeks.push({ kind: week.kind, starts_on: week.startsOn, matches });
  }
  return body;
}

/** For each week, what may be a mistake. None of it stops the Admin from saving. */
export function oddities(
  weeks: readonly DraftWeek[],
  coaches: ReadonlyMap<number, string>,
): string[][] {
  const met = new Map<string, number>();
  return weeks.map((week, i) => {
    const notes: string[] = [];
    const times = new Map<number, number>();
    for (const { a, b } of week.matches) {
      for (const slot of [a, b]) {
        if (slot !== null) times.set(slot, (times.get(slot) ?? 0) + 1);
      }
      if (a === null || b === null) continue;
      const pair = [a, b].sort((x, y) => x - y).join();
      const before = met.get(pair);
      if (before !== undefined) {
        const when = before === i + 1 ? "twice this week" : `in week ${before} too`;
        notes.push(`${coaches.get(a) ?? "?"} and ${coaches.get(b) ?? "?"} play ${when}.`);
      }
      met.set(pair, i + 1);
    }
    const named = (keep: (matches: number) => boolean) =>
      [...coaches].filter(([slot]) => keep(times.get(slot) ?? 0)).map(([, name]) => name);
    const busy = named((n) => n > 1);
    if (busy.length > 0) notes.push(`More than one match: ${busy.join(", ")}.`);
    // Hardly anyone plays in a Catch-up Week, so it's normal there.
    const idle = named((n) => n === 0);
    if (idle.length > 0 && week.kind !== "catch-up") notes.push(`No match: ${idle.join(", ")}.`);
    return notes;
  });
}
