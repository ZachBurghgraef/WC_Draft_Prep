import type { Season, TimeRange, Week } from "./types";

const HOUR = 60 * 60 * 1000;

/** The start of every whole hour a Match can be played in: after the week's deadline, before the
 * week ends. */
export function playableHours(week: Week): string[] {
  const end = new Date(week.ends_at).getTime();
  const hours = [];
  let at = Math.ceil(new Date(week.deadline).getTime() / HOUR) * HOUR;
  for (; at + HOUR <= end; at += HOUR) hours.push(new Date(at).toISOString());
  return hours;
}

/** The hours that lie in these times. */
export function hoursIn(hours: readonly string[], times: readonly TimeRange[]): string[] {
  return hours.filter((hour) => {
    const at = new Date(hour).getTime();
    return times.some(
      (t) => new Date(t.start).getTime() <= at && at + HOUR <= new Date(t.end).getTime(),
    );
  });
}

/** Those hours as times, for the API, which joins the ones that touch. */
export function asTimes(hours: Iterable<string>): TimeRange[] {
  const times: TimeRange[] = [];
  for (const start of [...hours].toSorted()) {
    const end = new Date(new Date(start).getTime() + HOUR).toISOString();
    const last = times.at(-1);
    if (last?.end === start) last.end = end;
    else times.push({ start, end });
  }
  return times;
}

/** The next week the Coach has to say when they're free: its deadline is ahead, and they have a
 * Match without a time in it, or may have one that's still a secret. */
export function weekToAnswer(
  season: Pick<Season, "my_slot_id">,
  weeks: readonly Week[],
  now: Date,
): Week | undefined {
  const me = season.my_slot_id;
  return weeks.find((week) => {
    if (!canAnswer(week, now)) return false;
    const mine = week.matches.filter((m) => m.slot_a_id === me || m.slot_b_id === me);
    return week.hidden || mine.some((m) => !m.result && !m.plays_at);
  });
}

/** Whether a Coach can still say when they're free that week. */
export function canAnswer(week: Week, now: Date): boolean {
  // The site can be deployed before the server says when a week ends.
  return Boolean(week.ends_at) && new Date(week.deadline) > now;
}
