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
          className="field bg-surface text-sm"
        />
        <button disabled={busy} className="btn-main text-sm">
          {current ? "Change" : "Link"}
        </button>
      </form>
      {state.error && (
        <p role="alert" className="text-sm text-bad">
          {state.error}
        </p>
      )}
      {state.request ? (
        <div className="card space-y-2 bg-surface p-4 text-sm">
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
            <li>Type the code in the &quot;Link your name&quot; chat that opens there.</li>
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
