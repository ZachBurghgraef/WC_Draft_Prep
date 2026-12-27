import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { adminLeagues, requireCoach } from "@/lib/access/session";
import { currentSeason, pastSeason, seasonSchedule, unfinishedSeasons } from "@/lib/season/load";
import { coachNames } from "@/lib/season/schedule";
import type { Season } from "@/lib/season/types";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Enter the schedule" };

/** No season: the current one. */
type Search = Promise<{ season?: string }>;

export default function SchedulePage({ searchParams }: { searchParams: Search }) {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Schedule</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Schedule searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Schedule({ searchParams }: { searchParams: Search }) {
  if (adminLeagues(await requireCoach()).length === 0) {
    return <p className="text-sm text-muted">Only league admins can see this page.</p>;
  }
  const current = await currentSeason();
  const older = current ? await unfinishedSeasons(current.league_id) : [];
  const { season: asked } = await searchParams;
  const season = asked && current ? await pastSeason(current.league_id, Number(asked)) : current;
  const links = current && <SeasonLinks seasons={[current, ...older]} shown={season?.id} />;
  const coaches = season ? [...coachNames(season)] : [];
  if (!season || coaches.length < 2) {
    return (
      <>
        {links}
        <p className="text-sm text-muted">
          Put at least two coaches in a pool first, on the season setup page.
        </p>
      </>
    );
  }
  const { weeks } = await seasonSchedule(season);
  return (
    <>
      {links}
      <ScheduleForm
        // A saved Schedule comes back with its Matches' ids, so start again from it.
        key={`${season.id} ${JSON.stringify(weeks)}`}
        seasonId={season.id}
        leagueId={season.league_id}
        coaches={coaches}
        weeks={weeks}
      />
    </>
  );
}

/** The current Season and any older one that still has Matches to play. */
function SeasonLinks({ seasons, shown }: { seasons: Season[]; shown?: number }) {
  if (seasons.length < 2) return null;
  return (
    <nav aria-label="Seasons" className="flex flex-wrap gap-4 text-sm">
      {seasons.map(({ id, name }, i) => (
        <Link
          key={id}
          href={i === 0 ? "/admin/schedule" : `/admin/schedule?season=${id}`}
          aria-current={id === shown ? "page" : undefined}
          className={id === shown ? "text-accent" : "text-muted hover:text-foreground"}
        >
          {name}
          {i === 0 ? " (current)" : " (matches left)"}
        </Link>
      ))}
    </nav>
  );
}
