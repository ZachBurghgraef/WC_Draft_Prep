"use client";

import { useState, useSyncExternalStore } from "react";
import { asTimes, hoursIn } from "@/lib/season/availability";
import type { TimeRange } from "@/lib/season/types";
import { useAct } from "@/lib/season/use-act";
import { enterAvailability } from "./actions";

const never = () => () => {};

/** The week's hours to tick, by day in the Coach's own time zone. The server doesn't know that zone,
 * so they appear once the page is running in the browser. */
export function AvailabilityForm({
  leagueId,
  seasonId,
  week,
  hours,
  times,
}: {
  leagueId: number;
  seasonId: number;
  week: number;
  hours: string[];
  /** What they entered before. null: nothing yet. */
  times: TimeRange[] | null;
}) {
  const inBrowser = useSyncExternalStore(
    never,
    () => true,
    () => false,
  );
  const [free, setFree] = useState(() => new Set(hoursIn(hours, times ?? [])));
  const [saved, setSaved] = useState(times);
  const [changed, setChanged] = useState(false);
  const { run, pending, problem } = useAct();
  if (!inBrowser) return <p className="text-sm text-muted">…</p>;

  const set = (which: readonly string[], on: boolean) => {
    setFree((before) => {
      const next = new Set(before);
      for (const hour of which) {
        if (on) next.add(hour);
        else next.delete(hour);
      }
      return next;
    });
    setChanged(true);
  };
  const save = (answer: TimeRange[]) =>
    run(async () => {
      const refused = await enterAvailability(leagueId, seasonId, week, answer);
      if (!refused) {
        setSaved(answer);
        setFree(new Set(hoursIn(hours, answer)));
        setChanged(false);
      }
      return refused;
    });
  const days = Map.groupBy(hours, (hour) =>
    new Date(hour).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }),
  );
  return (
    <div className="space-y-5 text-sm">
      {[...days].map(([day, its]) => {
        const all = its.every((hour) => free.has(hour));
        return (
          <fieldset key={day} className="space-y-2">
            <legend className="font-medium">{day}</legend>
            <button
              type="button"
              disabled={pending}
              onClick={() => set(its, !all)}
              className="text-muted underline hover:text-foreground"
            >
              {all ? "Clear" : "Any time on"} {day.split(",")[0]}
            </button>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8 lg:grid-cols-12">
              {its.map((hour) => (
                <label
                  key={hour}
                  className="cursor-pointer rounded border border-border px-1 py-1.5 text-center hover:bg-surface-2 has-checked:border-accent has-checked:bg-accent has-checked:font-medium has-checked:text-background has-focus-visible:outline-2"
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    disabled={pending}
                    checked={free.has(hour)}
                    onChange={(e) => set([hour], e.target.checked)}
                  />
                  {new Date(hour).toLocaleTimeString("en-US", {
                    hour: "numeric",
                    minute: new Date(hour).getMinutes() ? "2-digit" : undefined,
                  })}
                </label>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={pending || free.size === 0}
          onClick={() => save(asTimes(free))}
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          Save these times
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => save([])}
          className="rounded border border-border px-3 py-1.5 hover:bg-surface-2 disabled:opacity-50"
        >
          I can&apos;t play this week
        </button>
        {saved && !changed && (
          <p role="status">
            {saved.length > 0 ? "Your times are saved." : "Saved: you can't play this week."}
          </p>
        )}
      </div>
      {problem}
    </div>
  );
}
