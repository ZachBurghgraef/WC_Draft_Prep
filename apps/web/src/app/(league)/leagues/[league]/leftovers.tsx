import { weekToAnswer } from "@/lib/season/availability";
import { seasonSchedule } from "@/lib/season/load";
import { stillToPlay } from "@/lib/season/schedule";
import type { Season } from "@/lib/season/types";
import { MatchAlerts } from "../../match-alerts";
import { Matches, WeekTitle } from "./season-so-far";
import { WhenYoureFree } from "./when-youre-free";

/** What's left to play of an older Season, once a new one has started. */
export async function Leftovers({ season, isAdmin }: { season: Season; isAdmin: boolean }) {
  const { weeks } = await seasonSchedule(season);
  const left = stillToPlay(weeks);
  if (left.length === 0) return null;
  const toAnswer = weekToAnswer(season, weeks, new Date());
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Still to play from {season.name}</h2>
      <p className="max-w-2xl text-sm text-muted">
        These count for {season.name}, so bring a team from your {season.name} roster.
      </p>
      {isAdmin && <MatchAlerts season={season} weeks={weeks} older />}
      {toAnswer && <WhenYoureFree season={season} week={toAnswer} />}
      {left.map((week) => (
        <div key={week.number} className="space-y-2">
          <h3 className="text-sm">
            <WeekTitle week={week} />
          </h3>
          <Matches week={week} season={season} />
        </div>
      ))}
    </section>
  );
}
