import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DraftCard, DraftCardLink } from "@/components/draft-card";
import { requireCoach } from "@/lib/access/session";
import { leagueSeason } from "@/lib/season/load";
import { poolsByTime } from "@/lib/season/pools";
import { SignUpButton } from "./sign-up-button";

export const metadata: Metadata = { title: "Sign up for the league" };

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
        <h1 className="text-2xl font-semibold">Sign up for the league</h1>
        <p className="text-sm text-muted">
          {!season
            ? "There's no season yet, so there's nothing to sign up for."
            : mine
              ? `You're in ${mine.name} for ${season.name}.`
              : `Sign up to play in ${season.name}. An admin puts you in a pool, and you draft with that pool.`}
        </p>
      </header>
      {season && !mine && (
        <SignUpButton
          seasonId={season.id}
          signedUp={season.sign_ups.some((s) => s.slot_id === season.my_slot_id)}
        />
      )}
      {season && (
        <ul aria-label="Drafts" className="grid gap-4 sm:grid-cols-2">
          {poolsByTime(season).map((pool) => (
            <DraftCard key={pool.id} pool={pool} mine={pool === mine}>
              <DraftCardLink href="/draft">Drafting Time</DraftCardLink>
            </DraftCard>
          ))}
        </ul>
      )}
    </section>
  );
}
