"use client";

import { useAct } from "@/lib/season/use-act";
import { askToJoin, withdrawRequest } from "./actions";

/** Asks an Admin to let the Coach into a Pool, or takes that back. */
export function JoinButton({
  poolId,
  poolName,
  asked,
}: {
  poolId: number;
  poolName: string;
  asked: boolean;
}) {
  const { run, pending, problem } = useAct();
  return (
    <div className="space-y-2 text-sm">
      {asked ? (
        <p className="flex flex-wrap items-center gap-3">
          <span>You asked to join. An admin has to approve it.</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => withdrawRequest(poolId))}
            className="text-accent underline disabled:opacity-50"
          >
            Take it back
          </button>
        </p>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => askToJoin(poolId))}
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          Ask to join {poolName}
        </button>
      )}
      {problem}
    </div>
  );
}
