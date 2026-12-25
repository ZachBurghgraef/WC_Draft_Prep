import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { NotYet } from "@/components/not-yet";
import { requireCoach } from "@/lib/access/session";

export const metadata: Metadata = { title: "Results" };

export default async function ResultsPage({ params }: PageProps<"/leagues/[league]/results">) {
  const { league } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  if (!slot) notFound();
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Results</h1>
        <p className="text-sm text-muted">
          {slot.league_name} has no results yet. The site can&apos;t record matches until the
          schedule is built.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-3">
        <NotYet title="MVPs">
          Which Pokémon are doing the most for their coaches this season.
        </NotYet>
        <NotYet title="Stats">
          How each coach and Pokémon has done, this season and in past ones.
        </NotYet>
        <NotYet title="Replays">Every finished match, to watch again with both full sets.</NotYet>
      </div>
    </section>
  );
}
