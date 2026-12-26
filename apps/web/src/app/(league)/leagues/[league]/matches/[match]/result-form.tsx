"use client";

import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import type { MatchResult } from "@/lib/season/types";
import { useAct } from "@/lib/season/use-act";
import { clearResult, setResult } from "./actions";

const input = "rounded border border-border bg-background px-2 py-1.5";

interface Player {
  slot: number;
  name: string;
}

/** For an Admin: a Forfeit, or a result by hand. */
export function ResultForm({
  leagueId,
  seasonId,
  matchId,
  players,
  result,
  mayForfeit,
}: {
  leagueId: number;
  seasonId: number;
  matchId: number;
  players: [Player, Player];
  result: MatchResult | null;
  mayForfeit: boolean;
}) {
  const [how, setHow] = useState("");
  const [margin, setMargin] = useState(1);
  const { run, pending, problem } = useAct();
  const [a, b] = players;
  const outcomes = [
    ...[a, b].map((p) => ({
      label: `${p.name} won`,
      result: "admin" as const,
      winner_slot_id: p.slot,
    })),
    { label: `${a.name} forfeited`, result: "forfeit" as const, winner_slot_id: b.slot },
    { label: `${b.name} forfeited`, result: "forfeit" as const, winner_slot_id: a.slot },
    { label: "Both forfeited", result: "double-forfeit" as const, winner_slot_id: null },
  ];
  const chosen = outcomes.find((o) => o.label === how);
  const byHand = chosen?.result === "admin";
  return (
    <div className="max-w-xl space-y-3 text-sm">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!chosen) return;
          run(async () => {
            const refused = await setResult(leagueId, seasonId, matchId, {
              result: chosen.result,
              winner_slot_id: chosen.winner_slot_id,
              margin: byHand ? margin : null,
            });
            if (!refused) setHow("");
            return refused;
          });
        }}
      >
        <select
          required
          aria-label="Result"
          value={how}
          onChange={(e) => setHow(e.target.value)}
          className={input}
        >
          <option value="" disabled>
            Choose a result
          </option>
          {outcomes.map((o) => (
            <option key={o.label} disabled={o.result !== "admin" && !mayForfeit}>
              {o.label}
            </option>
          ))}
        </select>
        {byHand && (
          <label className="flex items-center gap-2">
            with
            <input
              type="number"
              required
              min={0}
              max={6}
              value={margin}
              onChange={(e) => setMargin(e.target.valueAsNumber)}
              className={`${input} w-16`}
            />
            Pokémon left
          </label>
        )}
        <button
          type="submit"
          disabled={pending || !chosen}
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          {pending ? "Saving…" : "Save the result"}
        </button>
      </form>
      {!mayForfeit && (
        <p className="text-muted">
          You can enter a forfeit once the match has been postponed three times, or if the weekly
          deadline passes with no time agreed.
        </p>
      )}
      <p className="text-muted">
        A forfeit is for a match that wasn&apos;t played: it&apos;s a 3–0 win, and no battle stats
        count. If someone gave up during the battle, choose who won and how many Pokémon they had
        left.
      </p>
      {problem}
      {result && (
        <ConfirmButton
          label="Clear the result"
          warning="The match goes back to not played, and its battle no longer counts."
          action={() => clearResult(leagueId, seasonId, matchId)}
        />
      )}
    </div>
  );
}
