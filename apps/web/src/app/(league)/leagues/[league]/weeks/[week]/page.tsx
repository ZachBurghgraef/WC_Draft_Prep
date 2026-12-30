import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { requireCoach } from "@/lib/access/session";
import { canAnswer, playableHours } from "@/lib/season/availability";
import { leagueSeason, myAvailability, pastSeason, seasonSchedule } from "@/lib/season/load";
import { AvailabilityForm } from "./availability-form";

export const metadata: Metadata = { title: "When you can play" };

/** Where a Coach says when they're free in one week, which nobody else sees. */
export default async function AvailabilityPage({
  params,
  searchParams,
}: PageProps<"/leagues/[league]/weeks/[week]">) {
  const { league, week: number } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  if (!slot) notFound();
  const { season: asked } = await searchParams;
  const season = asked
    ? await pastSeason(slot.league_id, Number(asked))
    : await leagueSeason(slot.league_id);
  if (!season) notFound();
  const { weeks } = await seasonSchedule(season);
  const week = weeks.find((w) => String(w.number) === number);
  if (!week) notFound();
  const times = await myAvailability(season, week.number);
  const hours = playableHours(week);
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <p className="text-sm">
          <Link href={`/leagues/${league}`} className="text-muted hover:text-foreground">
            ← {slot.league_name}
          </Link>{" "}
          <span className="text-muted">· {season.name}</span>
        </p>
        <h1 className="text-2xl font-semibold">When can you play in week {week.number}?</h1>
      </header>
      {!canAnswer(week, new Date()) ? (
        <p className="text-sm text-muted">
          The deadline for this week has passed. You can still suggest a time on your match&apos;s
          page.
        </p>
      ) : hours.length === 0 ? (
        <p className="text-sm text-muted">
          This week&apos;s deadline leaves no time to play after it, so agree a time on your
          match&apos;s page. An admin can move the deadline.
        </p>
      ) : (
        <>
          <div className="max-w-xl space-y-2 text-sm text-muted">
            <p>
              Choose every hour you could start a match, by <LocalTime iso={week.deadline} />. Then
              the site picks a time that you and your opponent can both make. Only the time it picks
              is shown to anyone.
            </p>
            <p>
              If you have no time in common, the match moves to the next week. If you don&apos;t
              answer and haven&apos;t agreed a time, you forfeit it.
              {week.hidden &&
                " Who plays whom is still a secret, so answer even if you don't see a match."}
            </p>
          </div>
          <AvailabilityForm
            leagueId={season.league_id}
            seasonId={season.id}
            week={week.number}
            hours={hours}
            times={times ?? null}
          />
        </>
      )}
    </section>
  );
}
