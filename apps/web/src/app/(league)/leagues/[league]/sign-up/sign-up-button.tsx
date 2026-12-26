"use client";

import { useAct } from "@/lib/season/use-act";
import { signUp, withdrawSignUp } from "./actions";

/** Signs the Coach up for the Season, or takes that back. */
export function SignUpButton({ seasonId, signedUp }: { seasonId: number; signedUp: boolean }) {
  const { run, pending, problem } = useAct();
  return (
    <div className="space-y-2 text-sm">
      {signedUp ? (
        <p className="flex flex-wrap items-center gap-3">
          <span>You&apos;re signed up. An admin will put you in a pool.</span>
          <button
            type="button"
            disabled={pending}
            onClick={() => run(() => withdrawSignUp(seasonId))}
            className="text-accent underline disabled:opacity-50"
          >
            Take it back
          </button>
        </p>
      ) : (
        <button
          type="button"
          disabled={pending}
          onClick={() => run(() => signUp(seasonId))}
          className="rounded bg-accent px-3 py-1.5 font-medium text-background disabled:opacity-50"
        >
          Sign up
        </button>
      )}
      {problem}
    </div>
  );
}
