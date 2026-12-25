import type { Metadata } from "next";
import { DraftCard, DraftCardLink } from "@/components/draft-card";
import { currentSeason } from "@/lib/season/load";
import { poolsByTime } from "@/lib/season/pools";

export const metadata: Metadata = { title: "Drafting Time" };

export default async function DraftingTimePage() {
  const season = await currentSeason();
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Drafting Time</h1>
        <p className="text-sm text-muted">When each pool drafts, in your own time zone.</p>
      </header>
      {season && season.pools.length > 0 ? (
        <ul aria-label="Drafts" className="grid gap-4 sm:grid-cols-2">
          {poolsByTime(season).map((pool) => {
            const mine = pool.id === season.my_pool_id;
            return (
              <DraftCard key={pool.id} pool={pool} mine={mine}>
                <DraftCardLink href={`/draft/room?pool=${pool.id}`}>
                  {pool.name} Draft Board
                </DraftCardLink>
                {mine && pool.draft_status === "waiting" && (
                  <DraftCardLink href="/planner">Plan your draft</DraftCardLink>
                )}
              </DraftCard>
            );
          })}
        </ul>
      ) : (
        <p className="text-sm text-muted">There&apos;s no draft yet.</p>
      )}
    </section>
  );
}
