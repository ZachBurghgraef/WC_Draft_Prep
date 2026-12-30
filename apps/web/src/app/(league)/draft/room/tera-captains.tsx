"use client";

import { useState, useTransition } from "react";
import { Sprite } from "@/components/sprite";
import { draftRules, limitsOf, rosterOf } from "@/lib/season/draft-rules";
import type { DraftCoach, DraftMon, SeasonSettings } from "@/lib/season/types";
import { nameTeraCaptains } from "./actions";

/** Coaches choose Tera Captains as they draft. Afterwards they can still change them here. */
export function TeraCaptains({
  poolId,
  me,
  settings,
  byId,
}: {
  poolId: number;
  me: DraftCoach;
  settings: SeasonSettings;
  byId: Map<string, DraftMon>;
}) {
  // Whom they'll have once every trade has started.
  const mons = me.upcoming ?? me.current;
  const named = me.upcoming_captains ?? me.tera_captains;
  const [chosen, setChosen] = useState<string[]>(named);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const price = (speciesId: string) => byId.get(speciesId)?.teraPoints ?? null;
  const rules = draftRules(limitsOf(settings), [...byId.values()]);
  const roster = rosterOf(mons, chosen, byId);
  const refused = rules.whyNotCaptains(roster);
  const { pointsLeft, captainPoints } = rules.tally(roster);
  const saved = chosen.length > 0 && [...chosen].sort().join() === [...named].sort().join();
  return (
    <section className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm">
      <h2 className="text-base font-medium">Your Tera Captains</h2>
      <p className="text-muted">
        Choose up to {settings.tera_captains}, worth at most {settings.tera_budget} points together.
        A captain costs its captain price instead of its normal one, out of your{" "}
        {settings.point_budget} points. Only captains can Terastallize this season. The ones you
        chose while drafting are ticked.
      </p>
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {mons.map((p) => (
          <label key={p.species_id} className="flex items-center gap-2">
            <input
              type="checkbox"
              disabled={price(p.species_id) === null}
              checked={chosen.includes(p.species_id)}
              onChange={(e) =>
                setChosen(
                  e.target.checked
                    ? [...chosen, p.species_id]
                    : chosen.filter((id) => id !== p.species_id),
                )
              }
            />
            <Sprite id={byId.get(p.species_id)?.sprite ?? p.species_id} size={34} />
            {byId.get(p.species_id)?.name ?? p.species_id}{" "}
            <span className="text-muted tabular-nums">
              {captainPrice(p.points, price(p.species_id))}
            </span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={refused !== null || saved || pending}
          onClick={() => start(async () => setError(await nameTeraCaptains(poolId, chosen)))}
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          {saved ? "Saved" : "Save Tera Captains"}
        </button>
        <span className={refused ? "text-red-400" : "text-muted"}>
          {chosen.length} chosen, {captainPoints} of {settings.tera_budget} captain points.{" "}
          {pointsLeft} of your {settings.point_budget} points left.
          {refused && ` Not allowed: ${refused.message}.`}
        </span>
      </div>
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </section>
  );
}

function captainPrice(points: number, tera: number | null): string {
  if (tera === null) return `${points}, can't be a captain`;
  return tera === points ? `${points}` : `${points}, or ${tera} as a captain`;
}
