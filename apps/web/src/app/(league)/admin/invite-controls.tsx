"use client";

import { useState, useTransition } from "react";
import { createInvite, revokeInvite, type InviteState } from "./actions";

// The link is shown once, right after it's made: the server keeps only a hash of it.
export function InviteControls({ slotId, label }: { slotId: number; label: string }) {
  const [state, setState] = useState<InviteState>({});
  const [pending, start] = useTransition();
  return (
    <div className="space-y-1">
      <div className="flex gap-3">
        <button
          disabled={pending}
          aria-label={`Create invite link for ${label}`}
          onClick={() => start(async () => setState(await createInvite(slotId, location.origin)))}
          className="text-accent underline disabled:opacity-50"
        >
          {state.link ? "New link" : "Create invite link"}
        </button>
        <button
          disabled={pending}
          aria-label={`Cancel invite for ${label}`}
          onClick={() => start(async () => setState(await revokeInvite(slotId)))}
          className="text-muted underline disabled:opacity-50"
        >
          Cancel invite
        </button>
      </div>
      {state.link && (
        <input
          readOnly
          aria-label={`Invite link for ${label}`}
          value={state.link}
          onFocus={(e) => e.currentTarget.select()}
          className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-xs"
        />
      )}
      {state.error && (
        <p role="alert" className="text-red-400">
          {state.error}
        </p>
      )}
    </div>
  );
}
