"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

const SHOWS = {
  all: {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  },
  day: { dateStyle: "medium" },
  clock: { hour: "numeric", minute: "2-digit" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

/** A date and time in the reader's own time zone. The server doesn't know it, so the text appears
 * once the page is running in the browser. */
export function LocalTime({ iso, show = "all" }: { iso: string; show?: keyof typeof SHOWS }) {
  const text = useSyncExternalStore(
    never,
    () => new Date(iso).toLocaleString("en-US", SHOWS[show]),
    () => "…",
  );
  return <time dateTime={iso}>{text}</time>;
}

// Only for text drawn in the browser alone. A server page can't call these, because this is a
// client file.

/** "Sunday, February 14" */
export const localDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });

/** "7 PM", or "7:30 PM" in a zone that is off by half an hour. */
export function localHour(iso: string): string {
  const time = new Date(iso);
  return time.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: time.getMinutes() ? "2-digit" : undefined,
  });
}
