import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftCard, DraftCardLink } from "@/components/draft-card";
import { requireCoach } from "@/lib/access/session";
import { leagueSeason } from "@/lib/season/load";
import { poolsByTime } from "@/lib/season/pools";
import { JoinButton } from "./join-button";

export const metadata: Metadata = { title: "Sign up for a draft" };

export default async function SignUpPage({ params }: PageProps<"/leagues/[league]/sign-up">) {
  const { league } = await params;
  const coach = await requireCoach();
  const slot = coach.slots.find((s) => String(s.league_id) === league);
  if (!slot) notFound();
  const season = await leagueSeason(slot.league_id);
  const mine = season?.pools.find((pool) => pool.id === season.my_pool_id);
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Sign up for a draft</h1>
        <p className="text-sm text-muted">
          {!season
            ? "There's no season yet, so there's no draft to join."
            : mine
              ? `You're in ${mine.name} for ${season.name}.`
              : "Choose a pool to ask for a place in its draft. An admin approves who gets in."}
        </p>
      </header>
      {season && (
        <ul aria-label="Drafts" className="grid gap-4 sm:grid-cols-2">
          {poolsByTime(season).map((pool) => (
            <DraftCard key={pool.id} pool={pool} mine={pool === mine}>
              <DraftCardLink href="/draft">Drafting Time</DraftCardLink>
              {!mine && pool.draft_status === "waiting" && (
                <JoinButton
                  poolId={pool.id}
                  poolName={pool.name}
                  asked={season.join_requests.some(
                    (r) => r.slot_id === season.my_slot_id && r.pool_id === pool.id,
                  )}
                />
              )}
            </DraftCard>
          ))}
        </ul>
      )}
    </section>
  );
}
