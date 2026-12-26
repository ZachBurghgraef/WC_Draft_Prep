"use client";

import { LocalTime } from "@/components/local-time";
import type { MatchOffer } from "@/lib/season/types";
import { useAct } from "@/lib/season/use-act";
import { dropOffer, suggestPostponing, suggestTime } from "./actions";

const main = "rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50";
const quiet = "rounded border border-border px-3 py-1.5 hover:bg-surface-2 disabled:opacity-50";

/** For the two Coaches: agree when to play, or to postpone. */
export function TimeForm({
  leagueId,
  seasonId,
  matchId,
  opponent,
  offer,
  mine,
  mayPostpone,
}: {
  leagueId: number;
  seasonId: number;
  matchId: number;
  opponent: string;
  offer: MatchOffer | null;
  /** Whether the offer is the signed-in Coach's own. */
  mine: boolean;
  mayPostpone: boolean;
}) {
  const { run, pending, problem } = useAct();
  const suggested = offer?.plays_at;
  const accept = () =>
    suggested
      ? suggestTime(leagueId, seasonId, matchId, suggested)
      : suggestPostponing(leagueId, seasonId, matchId);
  return (
    <div className="max-w-xl space-y-4 text-sm">
      {offer && (
        <div className="space-y-2 rounded-lg border border-accent bg-surface p-3">
          <p>
            {mine ? "You" : opponent} suggested{" "}
            {suggested ? (
              <>
                playing on <LocalTime iso={suggested} />
              </>
            ) : (
              "postponing to the next week"
            )}
            .{mine && ` Waiting for ${opponent}.`}
          </p>
          <div className="flex flex-wrap gap-3">
            {!mine && (suggested || mayPostpone) && (
              <button type="button" disabled={pending} onClick={() => run(accept)} className={main}>
                Agree
              </button>
            )}
            <button
              type="button"
              disabled={pending}
              onClick={() => run(() => dropOffer(leagueId, seasonId, matchId))}
              className={quiet}
            >
              {mine ? "Take it back" : "Turn it down"}
            </button>
          </div>
        </div>
      )}
      <form
        className="flex flex-wrap items-end gap-2"
        action={(form) =>
          // Typed in the Coach's own time zone; the server stores the moment.
          run(() =>
            suggestTime(
              leagueId,
              seasonId,
              matchId,
              new Date(String(form.get("when"))).toISOString(),
            ),
          )
        }
      >
        <label className="space-y-1">
          <span className="block">{offer ? "Suggest another time" : "Suggest a time"}</span>
          <input
            type="datetime-local"
            name="when"
            required
            className="rounded border border-border bg-background px-2 py-1.5"
          />
        </label>
        <button type="submit" disabled={pending} className={quiet}>
          Suggest it
        </button>
      </form>
      {mayPostpone && (!offer || suggested) && (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => suggestPostponing(leagueId, seasonId, matchId))}
          className="text-muted underline hover:text-foreground disabled:opacity-50"
        >
          Suggest postponing to the next week
        </button>
      )}
      {problem}
    </div>
  );
}
