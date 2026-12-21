"use client";

import { useActionState } from "react";
import { linkShowdownName, type FormState } from "./actions";

export function ShowdownNameForm({ current }: { current: string | null }) {
  const [state, action, pending] = useActionState<FormState, FormData>(linkShowdownName, {});
  return (
    <form action={action} className="space-y-2">
      <div className="flex gap-2">
        <input
          name="name"
          aria-label="Showdown username"
          defaultValue={current ?? ""}
          maxLength={18}
          required
          className="rounded border border-border bg-surface px-3 py-1.5 text-sm"
        />
        <button
          disabled={pending}
          className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
        >
          {current ? "Change" : "Link"}
        </button>
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}
      {state.ok && <p className="text-sm text-green-400">{state.ok}</p>}
    </form>
  );
}
