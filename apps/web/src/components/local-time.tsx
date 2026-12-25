"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/** A date and time in the reader's own time zone. The server doesn't know it, so the text appears
 * once the page is running in the browser. */
export function LocalTime({ iso }: { iso: string }) {
  const text = useSyncExternalStore(
    never,
    () =>
      new Date(iso).toLocaleString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      }),
    () => "…",
  );
  return <time dateTime={iso}>{text}</time>;
}
