import type { Metadata } from "next";
import { DraftCard, DraftCardLink } from "@/components/draft-card";
import { NotYet } from "@/components/not-yet";
import { currentSeason } from "@/lib/season/load";
import { poolsByTime } from "@/lib/season/pools";

export const metadata: Metadata = { title: "Event Board" };

export default async function EventsPage() {
  const season = await currentSeason();
  const drafts = season ? poolsByTime(season).filter((pool) => pool.draft_status !== "done") : [];
  return (
    <section className="space-y-6">
      <h1 className="text-2xl font-semibold">Event Board</h1>
      {drafts.length > 0 ? (
        <ul aria-label="Coming up" className="grid gap-4 sm:grid-cols-2">
          {drafts.map((pool) => (
            <DraftCard key={pool.id} pool={pool} mine={pool.id === season?.my_pool_id}>
              <DraftCardLink href="/draft">Drafting Time</DraftCardLink>
            </DraftCard>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No drafts are coming up.</p>
      )}
      <NotYet title="Matches, deadlines and posted events">
        Match nights, deadlines and anything an admin posts will show up here, with a calendar.
      </NotYet>
    </section>
  );
}
