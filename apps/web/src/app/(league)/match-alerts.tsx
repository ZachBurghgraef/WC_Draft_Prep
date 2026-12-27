import Link from "next/link";
import { matchAlerts } from "@/lib/season/load";
import { alertText, coachNames } from "@/lib/season/schedule";
import type { Season, Week } from "@/lib/season/types";

/** For Admins: the Matches that need them. Nothing when there are none. */
export async function MatchAlerts({
  season,
  weeks,
  older = false,
}: {
  season: Season;
  weeks: Week[];
  /** Whether a newer Season has started, so the heading has to say which one this is. */
  older?: boolean;
}) {
  const alerts = await matchAlerts(season);
  if (alerts.length === 0) return null;
  const title = `Matches that need an admin${older ? ` in ${season.name}` : ""}`;
  const names = coachNames(season);
  const name = (slot: number) => names.get(slot) ?? "A coach who left";
  const matches = new Map(
    weeks.flatMap((week) => week.matches.map((match) => [match.id, { week, match }] as const)),
  );
  return (
    <section className="space-y-3 rounded-lg border border-accent bg-surface p-4">
      <h2 className="text-lg font-medium">{title}</h2>
      <ul aria-label={title} className="space-y-2 text-sm">
        {alerts.map((alert) => {
          const found = matches.get(alert.match_id);
          if (!found) return null;
          const { week, match } = found;
          return (
            <li key={`${alert.match_id}-${alert.kind}`}>
              <Link
                href={`/leagues/${season.league_id}/matches/${match.id}`}
                className="text-accent underline"
              >
                {name(match.slot_a_id)} vs {name(match.slot_b_id)}
              </Link>
              , week {week.number}: {alertText(alert, name)}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
