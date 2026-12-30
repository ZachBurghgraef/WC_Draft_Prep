import { RosterProblems } from "@/components/roster-problems";
import type { Team } from "@/lib/season/teams";
import type { Season } from "@/lib/season/types";

/** What each finished Roster costs under the rules above, and which ones no longer fit them. */
export function Rosters({ season, teams }: { season: Season; teams: readonly Team[] }) {
  if (teams.length === 0) return null;
  const budget = season.settings.point_budget;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium">Rosters</h2>
      <ul aria-label="Rosters" className="max-w-3xl space-y-2 text-sm">
        {teams.map((team) => (
          <li
            key={team.slotId}
            className="flex flex-wrap gap-x-4 rounded-control border border-border bg-surface px-3 py-2"
          >
            <span className="font-medium">{team.coach}</span>
            {season.pools.length > 1 && <span className="text-muted">{team.poolName}</span>}
            <span className="text-muted">
              {team.picks.length} Pokémon, {budget - team.pointsLeft} of {budget} points,{" "}
              {team.teraCaptains.length} Tera Captains
            </span>
            <RosterProblems problems={team.problems} />
          </li>
        ))}
      </ul>
    </section>
  );
}
