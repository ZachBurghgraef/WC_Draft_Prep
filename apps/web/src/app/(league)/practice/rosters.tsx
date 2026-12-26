"use client";

import { Sprite } from "@/components/sprite";
import { BOTH_SIDES, SideLabel, type Side } from "@/components/team-label";
import { useWeekSets } from "@/lib/prep/week-sets";

interface Mon {
  name: string;
  sprite: string;
}

/** Both teams, with the moves the Coach chose on the prep sheet, which only this browser has. */
export function PracticeRosters({ matchup, ...sides }: { matchup: string } & Record<Side, Mon[]>) {
  const sets = useWeekSets(matchup);
  return (
    <div className="grid items-start gap-4 sm:grid-cols-2">
      {BOTH_SIDES.map((side) => (
        <section
          key={side}
          aria-label={side === "you" ? "Your side" : "Their side"}
          className="space-y-3 rounded-lg border border-border bg-surface p-5 text-sm"
        >
          <h2 className="font-medium">
            <SideLabel side={side} />
          </h2>
          <ul className="space-y-2">
            {sides[side].map(({ name, sprite }) => (
              <li key={name} className="flex items-center gap-3">
                <Sprite id={sprite} size={34} />
                <span>
                  <span className="block">{name}</span>
                  {side === "you" && sets[name]?.length ? (
                    <span className="text-muted">{sets[name].join(", ")}</span>
                  ) : null}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
