"use client";

import { ConfirmButton } from "@/components/confirm-button";
import { postpone } from "./actions";

/** For an Admin, at any time. */
export function PostponeButton({
  leagueId,
  seasonId,
  matchId,
}: {
  leagueId: number;
  seasonId: number;
  matchId: number;
}) {
  return (
    <ConfirmButton
      label="Postpone it for them"
      warning="The match moves to the next week and loses its agreed time."
      action={() => postpone(leagueId, seasonId, matchId)}
    />
  );
}
