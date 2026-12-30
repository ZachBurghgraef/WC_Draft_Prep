import type { Metadata } from "next";
import { Suspense } from "react";
import { BattleServerLink } from "@/components/battle-server-link";
import { ScrimmageResult } from "./scrimmage-result";

export const metadata: Metadata = { title: "Battle" };

const PROBLEMS: Record<string, string> = {
  "hidden-address":
    "The league server couldn't tell which network you're on, so it couldn't let you in. Tell a league admin.",
  "api-unavailable": "The league server didn't answer. Try again in a minute.",
  "not-your-match":
    "You can't play that match. It may have a result already, or you aren't one of its two coaches.",
};

export default function BattlePage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string }>;
}) {
  return (
    <div className="space-y-6">
      <section className="max-w-xl space-y-4">
        <h1 className="text-2xl font-semibold">Battle</h1>
        <Suspense>
          <Problem searchParams={searchParams} />
        </Suspense>
        <p className="text-sm text-muted">
          League matches and scrimmages run on our own Pokémon Showdown server, played in the
          official Showdown client. The server only answers coaches who open it from here.
        </p>
        <p className="text-sm text-muted">
          To play a league match, press &ldquo;Play this match&rdquo; on the match&apos;s own page
          instead. It opens the same server, and tells it which match you&apos;re playing.
        </p>
        <BattleServerLink />
        <p className="text-sm text-muted">
          It stays open to the network you&apos;re on for 12 hours. If Showdown can&apos;t connect,
          or you change networks (say, from Wi-Fi to phone data), open it from here again.
        </p>
        <p className="text-sm text-muted">
          To scrimmage, challenge another coach there in the format &ldquo;[Gen 9] WC Draft
          Scrimmage&rdquo;. It never counts as your league match. When it ends, come back to this
          page to see what each Pokémon did. It isn&apos;t saved, and it&apos;s gone once you leave
          the page.
        </p>
      </section>
      <ScrimmageResult />
    </div>
  );
}

async function Problem({ searchParams }: { searchParams: Promise<{ problem?: string }> }) {
  const { problem } = await searchParams;
  const text = problem ? PROBLEMS[problem] : undefined;
  if (!text) return null;
  return (
    <p role="alert" className="text-sm text-red-400">
      {text}
    </p>
  );
}
