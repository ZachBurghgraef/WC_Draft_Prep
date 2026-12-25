"use client";

import { useState } from "react";
import { useAct } from "@/lib/season/use-act";
import { addReplay } from "./actions";

export function ReplayForm({
  leagueId,
  seasonId,
  matchId,
}: {
  leagueId: number;
  seasonId: number;
  matchId: number;
}) {
  const [link, setLink] = useState("");
  const { run, pending, problem } = useAct();
  return (
    <form
      className="max-w-xl space-y-2 text-sm"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => addReplay(leagueId, seasonId, matchId, link));
      }}
    >
      <label className="block space-y-1">
        <span>Replay link</span>
        <input
          required
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://replay.pokemonshowdown.com/gen9draft-1234567"
          className="block w-full rounded border border-border bg-background px-2 py-1.5"
        />
      </label>
      <button
        type="submit"
        disabled={pending}
        className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
      >
        {pending ? "Reading the replay…" : "Use this replay"}
      </button>
      {problem}
    </form>
  );
}
