import Link from "next/link";
import { SIDES, Dot } from "@/components/team-label";
import type { PrepMatchup } from "@/lib/prep/load";
import { OpponentMenu } from "./opponent-menu";

/** Whose Rosters the page is about, with a menu to prepare for someone else. */
export function MatchupBar({ matchup: { teams } }: { matchup: PrepMatchup }) {
  if (!teams) {
    return (
      <p className="text-sm text-muted">
        These are sample rosters. Once your draft is finished, this page shows your team by itself.
        See where it stands in{" "}
        <Link href="/leagues" className="text-accent underline">
          your league
        </Link>
        .
      </p>
    );
  }
  const { mine, opponent, opponents } = teams;
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span className="inline-flex items-center gap-1.5 font-medium">
        <Dot className={SIDES.you.color} />
        {mine.coach} (you)
      </span>
      <span className="text-muted">against</span>
      <span className="inline-flex items-center gap-1.5">
        <Dot className={SIDES.opponent.color} />
        <OpponentMenu
          chosen={opponent.slotId}
          options={opponents.map((team) => ({
            slotId: team.slotId,
            name: team.poolId === mine.poolId ? team.coach : `${team.coach} (${team.poolName})`,
          }))}
        />
      </span>
    </div>
  );
}
