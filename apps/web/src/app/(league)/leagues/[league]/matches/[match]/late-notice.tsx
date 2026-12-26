"use client";

import { useAct } from "@/lib/season/use-act";
import { runningLate } from "./actions";

/** Who warned that they'll be late or can't make it, and the button to say so yourself. */
export function LateNotice({
  leagueId,
  seasonId,
  matchId,
  late,
  mayWarn,
}: {
  leagueId: number;
  seasonId: number;
  matchId: number;
  /** The names of those who did, "You" for the signed-in Coach. */
  late: string[];
  mayWarn: boolean;
}) {
  const { run, pending, problem } = useAct();
  return (
    <div className="max-w-xl space-y-2 text-sm">
      {late.map((who) => (
        <p key={who}>
          {who} said {who === "You" ? "you" : "they"}&apos;ll be late or can&apos;t make it.
        </p>
      ))}
      {mayWarn && (
        <>
          <p className="text-muted">
            If you don&apos;t come and don&apos;t say so, the admins are told that you didn&apos;t
            show up.
          </p>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => runningLate(leagueId, seasonId, matchId))}
            className="rounded border border-border px-3 py-1.5 hover:bg-surface-2 disabled:opacity-50"
          >
            I&apos;ll be late or can&apos;t make it
          </button>
        </>
      )}
      {problem}
    </div>
  );
}
