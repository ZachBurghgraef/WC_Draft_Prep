"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { useAct } from "@/lib/season/use-act";
import { createSeason } from "./actions";

export function NewSeason({
  leagueId,
  replacing,
}: {
  leagueId: number;
  /** The name of the Season everyone sees now, if there is one. */
  replacing: string | null;
}) {
  const [name, setName] = useState(replacing === null ? "Season 1" : "");
  const { run, pending, problem } = useAct();
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-start gap-3">
        <input
          aria-label="New season name"
          placeholder="Name, e.g. Season 2"
          value={name}
          maxLength={100}
          onChange={(e) => setName(e.target.value)}
          className="rounded border border-border bg-surface px-3 py-1.5"
        />
        {replacing === null ? (
          <button
            type="button"
            disabled={pending || !name.trim()}
            onClick={() => run(() => createSeason(leagueId, name.trim()))}
            className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
          >
            Create season
          </button>
        ) : (
          name.trim() && (
            <ConfirmButton
              label="Create season"
              warning={`Everyone will see ${name.trim()} instead of ${replacing}. It copies these settings and point values, and coaches sign up again. Matches left in ${replacing} can still be played.`}
              action={() => createSeason(leagueId, name.trim())}
            />
          )
        )}
      </div>
      {problem}
    </div>
  );
}
