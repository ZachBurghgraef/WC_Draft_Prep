import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import { myAvailability } from "@/lib/season/load";
import type { Season, Week } from "@/lib/season/types";

/** Asks for the Coach's Availability, which they forfeit without. */
export async function WhenYoureFree({ season, week }: { season: Season; week: Week }) {
  const times = await myAvailability(season, week.number);
  if (times === undefined) return null;
  const href = `/leagues/${season.league_id}/weeks/${week.number}?season=${season.id}`;
  if (times) {
    return (
      <p className="text-sm text-muted">
        You&apos;ve said when you can play in week {week.number}.{" "}
        <Link href={href} className="text-accent underline">
          Change it
        </Link>{" "}
        until <LocalTime iso={week.deadline} />.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-accent bg-surface p-4 text-sm">
      <p>
        Say when you can play in week {week.number} by <LocalTime iso={week.deadline} />. If you
        don&apos;t, and haven&apos;t agreed a time, you forfeit your match.
      </p>
      <Link
        href={href}
        className="inline-block rounded bg-accent px-3 py-1.5 text-sm font-medium text-background"
      >
        Say when you&apos;re free
      </Link>
    </div>
  );
}
