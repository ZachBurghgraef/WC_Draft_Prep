"use client";

import { useActionState } from "react";
import { BattleServerLink } from "@/components/battle-server-link";
import { requestShowdownLink, type FormState } from "./actions";

export function ShowdownNameForm({
  current,
  pending,
}: {
  current: string | null;
  pending: { showdown_userid: string; expires_at: string } | null;
}) {
  const [state, action, busy] = useActionState<FormState, FormData>(requestShowdownLink, {});
  const until = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  return (
    <div className="space-y-3">
      {current && (
        <p className="text-sm">
          Linked: <strong>{current}</strong>
        </p>
      )}
      <form action={action} className="flex gap-2">
        <input
          name="name"
          aria-label="Showdown username"
          defaultValue={pending?.showdown_userid ?? current ?? ""}
          maxLength={18}
          required
          className="rounded border border-border bg-surface px-3 py-1.5 text-sm"
        />
        <button
          disabled={busy}
          className="rounded bg-accent px-3 py-1.5 text-sm font-medium text-background disabled:opacity-50"
        >
          {current ? "Change" : "Link"}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm text-red-400">
          {state.error}
        </p>
      )}
      {state.request ? (
        <div className="space-y-2 rounded-lg border border-border bg-surface p-4 text-sm">
          <p>
            Your code:{" "}
            <code className="text-lg font-semibold text-accent">{state.request.code}</code>
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>
              Open the battle server with the button below, and log in as{" "}
              <strong className="text-foreground">{state.request.showdown_userid}</strong> with its
              Showdown password.
            </li>
            <li>
              Type <code className="text-foreground">/leaguelink {state.request.code}</code> in any
              chat.
            </li>
          </ol>
          <BattleServerLink />
          <p className="text-muted">
            The code works once, until {until(state.request.expires_at)}. This proves the name is
            yours, so nobody else can link it.
          </p>
        </div>
      ) : (
        pending && (
          <p className="text-sm text-muted">
            Waiting for you to type the code as {pending.showdown_userid} on the battle server
            (until {until(pending.expires_at)}). Lost it? Press {current ? "Change" : "Link"} for a
            new one.
          </p>
        )
      )}
    </div>
  );
}
