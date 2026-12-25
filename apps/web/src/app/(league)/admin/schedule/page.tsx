import type { Metadata } from "next";
import { Suspense } from "react";
import { adminLeagues, requireCoach } from "@/lib/access/session";
import { currentSeason, seasonSchedule } from "@/lib/season/load";
import { coachNames } from "@/lib/season/schedule";
import { ScheduleForm } from "./schedule-form";

export const metadata: Metadata = { title: "Enter the schedule" };

export default function SchedulePage() {
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Schedule</h1>
      <Suspense fallback={<p className="text-sm text-muted">Loading…</p>}>
        <Schedule />
      </Suspense>
    </section>
  );
}

async function Schedule() {
  if (adminLeagues(await requireCoach()).length === 0) {
    return <p className="text-sm text-muted">Only league admins can see this page.</p>;
  }
  const season = await currentSeason();
  const coaches = season ? [...coachNames(season)] : [];
  if (!season || coaches.length < 2) {
    return (
      <p className="text-sm text-muted">
        Put at least two coaches in a pool first, on the season setup page.
      </p>
    );
  }
  const { weeks } = await seasonSchedule(season);
  return (
    <ScheduleForm
      // A saved Schedule comes back with its Matches' ids, so start again from it.
      key={JSON.stringify(weeks)}
      seasonId={season.id}
      leagueId={season.league_id}
      coaches={coaches}
      weeks={weeks}
    />
  );
}
