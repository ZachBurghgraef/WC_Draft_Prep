import type { Metadata } from "next";
import { NotYet } from "@/components/not-yet";
import { MatchupBar } from "@/app/(league)/prep/matchup-bar";
import { loadMatchup, oneParam } from "@/lib/prep/load";
import { matchupOf } from "@/lib/prep/matchup";
import { PracticeRosters } from "./rosters";

export const metadata: Metadata = { title: "Practice" };

/** "Try it out" on the prep sheet opens this with the same matchup. */
export default async function PracticePage({ searchParams }: PageProps<"/practice">) {
  const loaded = await loadMatchup(oneParam((await searchParams).vs));
  const { you, opponent } = matchupOf(loaded.rosters);
  const monsOf = ({ species }: typeof you) => species.map(({ name, sprite }) => ({ name, sprite }));
  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold">Practice</h1>
        <p className="text-sm text-muted">
          Try your matchup against the computer. Practice battles won&apos;t count or be saved. You
          can&apos;t start one yet, but the matchup and moves from your prep sheet are ready below.
        </p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        <NotYet title="Dumb AI">
          Uses its strongest move every turn and never switches. It brings the six Pokémon that cost
          your opponent the most points.
        </NotYet>
        <NotYet title="Experimental AI">A smarter opponent, after the dumb one works.</NotYet>
      </div>
      <MatchupBar matchup={loaded} />
      <PracticeRosters matchup={loaded.key} you={monsOf(you)} opponent={monsOf(opponent)} />
    </section>
  );
}
