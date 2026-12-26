import Link from "next/link";
import { SIDES, Dot } from "@/components/team-label";
import type { PrepMatchup } from "@/lib/prep/load";
import { OpponentMenu } from "./opponent-menu";

/** Whose Rosters the page is about, with a menu to prepare for someone else. */
export function MatchupBar({ matchup: { teams } }: { matchup: PrepMatchup }) {
  if (!teams) {
    return (
      <p className="text-sm text-muted">
        These are sample rosters, because you haven&apos;t drafted anyone yet. Your picks show up
        here as you make them in the{" "}
        <Link href="/draft/room" className="text-accent underline">
          Draft Board
        </Link>
        . Boards from the draft planner don&apos;t count as picks.
      </p>
    );
  }
  const { mine, opponent, opponents } = teams;
  const drafting = [mine, opponent].some((team) => team?.drafting);
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
      <span className="inline-flex items-center gap-1.5 font-medium">
        <Dot className={SIDES.you.color} />
        {mine.coach} (you)
      </span>
      <span className="text-muted">against</span>
      <span className="inline-flex items-center gap-1.5">
        <Dot className={SIDES.opponent.color} />
        {opponent ? (
          <OpponentMenu
            chosen={opponent.slotId}
            options={opponents.map((team) => ({
              slotId: team.slotId,
              name: team.poolId === mine.poolId ? team.coach : `${team.coach} (${team.poolName})`,
            }))}
          />
        ) : (
          "a sample team, until another coach has drafted someone"
        )}
      </span>
      {drafting && (
        <span className="text-muted">
          The draft is still going. Reload this page to see new picks.
        </span>
      )}
    </div>
  );
}
