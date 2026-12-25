import type { Metadata } from "next";
import Link from "next/link";
import { requireCoach } from "@/lib/access/session";
import { leagueSeason } from "@/lib/season/load";
import type { DraftStatus, Season } from "@/lib/season/types";

export const metadata: Metadata = { title: "Leagues" };

const DRAFT_NOTES: Record<DraftStatus, string> = {
  waiting: "Your pool hasn't drafted yet",
  live: "Your pool is drafting now",
  paused: "Your pool's draft is paused",
  done: "Your roster is ready",
};

function seasonNote(season: Season | null): string {
  if (!season) return "No season yet";
  const pool = season.pools.find((p) => p.id === season.my_pool_id);
  return `${season.name} · ${pool ? DRAFT_NOTES[pool.draft_status] : "You aren't in a pool yet"}`;
}

export default async function LeaguesPage() {
  const coach = await requireCoach();
  const leagues = await Promise.all(
    coach.slots.map(async (slot) => ({ slot, season: await leagueSeason(slot.league_id) })),
  );
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Leagues</h1>
      <ul className="grid gap-4 sm:grid-cols-2">
        {leagues.map(({ slot, season }) => (
          <li key={slot.id}>
            <Link
              href={`/leagues/${slot.league_id}`}
              className="block rounded-lg border border-border bg-surface p-5 transition hover:border-accent/60 hover:bg-surface-2"
            >
              <h2 className="font-medium">{slot.league_name}</h2>
              <p className="mt-1 text-sm text-muted">{seasonNote(season)}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
