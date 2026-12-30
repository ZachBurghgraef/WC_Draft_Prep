import Link from "next/link";
import { LocalTime } from "@/components/local-time";
import {
  coachNames,
  outcome,
  signed,
  weekToShow,
  yourPoolFirst,
  yoursFirst,
} from "@/lib/season/schedule";
import { dayText } from "@/lib/season/trades";
import type { PoolStandings, Season, Week } from "@/lib/season/types";

const KIND = { regular: "", rivalry: " · Rivalry Week", "catch-up": " · Catch-up Week" };

/** This week's Matches with the standings beside them, and the other weeks a click away. */
export function SeasonSoFar({
  season,
  weeks,
  standings,
}: {
  season: Season;
  weeks: Week[];
  standings: PoolStandings[];
}) {
  const shown = weekToShow(weeks);
  const others = weeks.filter((week) => week !== shown);
  return (
    <div className="grid items-start gap-8 lg:grid-cols-2">
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Schedule</h2>
        {shown && (
          <div className="space-y-2">
            <h3 className="text-sm">
              <WeekTitle week={shown} />
            </h3>
            <Matches week={shown} season={season} />
          </div>
        )}
        {others.map((week) => (
          <details key={week.number} className="space-y-2 text-sm">
            <summary className="cursor-pointer">
              <WeekTitle week={week} />
            </summary>
            <Matches week={week} season={season} />
          </details>
        ))}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-medium">Standings</h2>
        {yourPoolFirst(season, standings).map((table) => (
          <Standings key={table.pool_id} table={table} mySlot={season.my_slot_id} />
        ))}
      </section>
    </div>
  );
}

export function WeekTitle({ week }: { week: Week }) {
  return (
    <>
      <span className="font-medium">Week {week.number}</span>
      <span className="text-muted">
        {KIND[week.kind]} · from {dayText(week.starts_on)}
      </span>
    </>
  );
}

export function Matches({ week, season }: { week: Week; season: Season }) {
  if (week.matches.length === 0) {
    return (
      <p className="text-sm text-muted">
        {week.hidden ? "Who plays whom stays secret until this week begins." : "No matches yet."}
      </p>
    );
  }
  const names = coachNames(season);
  const name = (slot: number) => names.get(slot) ?? "A coach who left";
  return (
    <>
      <ul aria-label={`Week ${week.number} matches`} className="space-y-1 text-sm">
        {yoursFirst(season, week.matches).map((match) => {
          const mine = [match.slot_a_id, match.slot_b_id].includes(season.my_slot_id);
          return (
            <li
              key={match.id}
              className={`flex flex-wrap justify-between gap-x-4 rounded-control border bg-surface px-3 py-2 ${
                mine ? "border-accent" : "border-border"
              }`}
            >
              <Link
                href={`/leagues/${season.league_id}/matches/${match.id}`}
                className="hover:text-accent hover:underline"
              >
                {outcome(match, name) ?? `${name(match.slot_a_id)} vs ${name(match.slot_b_id)}`}
              </Link>
              {!match.result && (
                <span className="text-muted">
                  {match.postponements > 0 && "Postponed · "}
                  {match.offer && match.offer.slot_id !== season.my_slot_id ? (
                    <span className="text-accent">Waiting for your answer</span>
                  ) : match.plays_at ? (
                    <LocalTime iso={match.plays_at} />
                  ) : (
                    "No time agreed yet"
                  )}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {week.hidden && (
        <p className="text-sm text-muted">
          Coaches can&apos;t see the rest until this week begins.
        </p>
      )}
    </>
  );
}

function Standings({ table, mySlot }: { table: PoolStandings; mySlot: number }) {
  return (
    <table className="w-full text-left text-sm">
      <caption className="pb-1 text-left font-medium">{table.pool_name}</caption>
      <thead className="text-muted">
        <tr>
          <th scope="col" className="w-8 py-1 font-normal">
            <span className="sr-only">Place</span>
          </th>
          <th scope="col" className="py-1 font-normal">
            Coach
          </th>
          <th scope="col" className="w-24 py-1 text-right font-normal">
            Won–lost
          </th>
          <th scope="col" className="w-24 py-1 text-right font-normal">
            Differential
          </th>
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr
            key={row.slot_id}
            className={`border-t border-border ${row.slot_id === mySlot ? "font-semibold text-accent" : ""}`}
          >
            <td className="py-1.5 tabular-nums">{row.rank}</td>
            <th scope="row" className="py-1.5 [font-weight:inherit]">
              {row.name}
            </th>
            <td className="py-1.5 text-right tabular-nums">
              {row.wins}–{row.losses}
            </td>
            <td className="py-1.5 text-right tabular-nums">{signed(row.differential)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
