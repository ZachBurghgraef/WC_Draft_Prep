"use client";

import Link from "next/link";
import { useState } from "react";
import { ConfirmButton } from "@/components/confirm-button";
import { LocalTime } from "@/components/local-time";
import type { Slot } from "@/lib/access/api";
import type { JoinRequest, Pool, Season } from "@/lib/season/types";
import { addPool, answerRequest, removePool, savePool, setOrder, shuffleOrder } from "./actions";
import { useAct } from "@/lib/season/use-act";

const input = "rounded border border-border bg-surface px-3 py-1.5";
const button = `${input} hover:bg-surface-2 disabled:opacity-50`;
const STATUS = {
  waiting: "Not started",
  live: "Drafting now",
  paused: "Paused",
  done: "Finished",
} as const;

export function Pools({ season, slots }: { season: Season; slots: Slot[] }) {
  const { run, pending, problem } = useAct();
  const placed = new Set(season.pools.flatMap((p) => p.order.map((s) => s.slot_id)));
  const out = slots.filter((s) => !placed.has(s.id));
  const waiting = season.pools.filter((p) => p.draft_status === "waiting");
  return (
    <section className="space-y-4">
      <h2 className="text-lg font-medium">Pools and draft order</h2>
      <p className="max-w-2xl text-sm text-muted">
        Each pool drafts at its own time on its own board, so the same Pokémon can be drafted once
        in each. The order reverses every round.
      </p>
      <div className="grid gap-4 lg:grid-cols-2">
        {season.pools.map((pool) => (
          <PoolCard
            key={pool.id}
            pool={pool}
            requests={season.join_requests.filter((r) => r.pool_id === pool.id)}
          />
        ))}
      </div>
      {out.length > 0 && (
        <div className="space-y-2 text-sm">
          <h3 className="font-medium">Not in a pool</h3>
          <ul className="space-y-1">
            {out.map((slot) => (
              <li key={slot.id} className="flex flex-wrap items-center gap-3">
                <span>{slot.coach_name ?? `${slot.label} (nobody yet)`}</span>
                {waiting.map((pool) => (
                  <button
                    key={pool.id}
                    type="button"
                    disabled={pending}
                    onClick={() =>
                      run(() => setOrder(pool.id, [...pool.order.map((s) => s.slot_id), slot.id]))
                    }
                    className="text-accent underline disabled:opacity-50"
                  >
                    Add to {pool.name}
                  </button>
                ))}
              </li>
            ))}
          </ul>
        </div>
      )}
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          run(() =>
            addPool(season.id, `Pool ${String.fromCharCode(65 + (season.pools.length % 26))}`),
          )
        }
        className={`${button} text-sm`}
      >
        Add a pool
      </button>
      {problem}
    </section>
  );
}

function PoolCard({ pool, requests }: { pool: Pool; requests: JoinRequest[] }) {
  const { run, pending, problem } = useAct();
  const waiting = pool.draft_status === "waiting";
  const ids = pool.order.map((s) => s.slot_id);
  const move = (from: number, to: number) => {
    const next = [...ids];
    next.splice(to, 0, ...next.splice(from, 1));
    run(() => setOrder(pool.id, next));
  };
  return (
    <div
      role="group"
      aria-label={pool.name}
      className="space-y-3 rounded-lg border border-border bg-surface p-4 text-sm"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-base font-medium">{pool.name}</h3>
        <span className="text-muted">
          {STATUS[pool.draft_status]} ·{" "}
          <Link href={`/draft/room?pool=${pool.id}`} className="text-accent underline">
            Open the Draft Board
          </Link>
        </span>
      </div>
      {waiting && <PoolDetails key={`${pool.name} ${pool.draft_at}`} pool={pool} />}
      <ol className="space-y-1">
        {pool.order.map((slot, i) => (
          <li key={slot.slot_id} className="flex items-center gap-3">
            <span className="w-5 text-right text-muted tabular-nums">{i + 1}</span>
            <span className="grow">{slot.coach_name ?? `${slot.label} (nobody yet)`}</span>
            {waiting && (
              <>
                <button
                  type="button"
                  disabled={pending || i === 0}
                  aria-label={`Move ${slot.coach_name ?? slot.label} up`}
                  onClick={() => move(i, i - 1)}
                  className="px-1 text-muted hover:text-foreground disabled:opacity-30"
                >
                  ↑
                </button>
                <button
                  type="button"
                  disabled={pending || i === ids.length - 1}
                  aria-label={`Move ${slot.coach_name ?? slot.label} down`}
                  onClick={() => move(i, i + 1)}
                  className="px-1 text-muted hover:text-foreground disabled:opacity-30"
                >
                  ↓
                </button>
                <button
                  type="button"
                  disabled={pending}
                  aria-label={`Take ${slot.coach_name ?? slot.label} out of ${pool.name}`}
                  onClick={() =>
                    run(() =>
                      setOrder(
                        pool.id,
                        ids.filter((id) => id !== slot.slot_id),
                      ),
                    )
                  }
                  className="px-1 text-muted hover:text-foreground disabled:opacity-30"
                >
                  ×
                </button>
              </>
            )}
          </li>
        ))}
        {pool.order.length === 0 && <li className="text-muted">No coaches yet.</li>}
      </ol>
      {requests.length > 0 && (
        <ul aria-label={`Asking to join ${pool.name}`} className="space-y-1">
          {requests.map(({ slot_id, label, coach_name }) => {
            const name = coach_name ?? label;
            return (
              <li key={slot_id} className="flex flex-wrap items-center gap-3">
                <span className="grow">{name} is asking to join</span>
                {(["approve", "decline"] as const).map((answer) => (
                  <button
                    key={answer}
                    type="button"
                    disabled={pending}
                    aria-label={`${answer === "approve" ? "Approve" : "Decline"} ${name}`}
                    onClick={() => run(() => answerRequest(pool.id, slot_id, answer))}
                    className="text-accent underline disabled:opacity-50"
                  >
                    {answer === "approve" ? "Approve" : "Decline"}
                  </button>
                ))}
              </li>
            );
          })}
        </ul>
      )}
      {waiting && (
        <div className="flex flex-wrap items-start gap-4">
          <button
            type="button"
            disabled={pending || ids.length < 2}
            onClick={() => run(() => shuffleOrder(pool.id))}
            className={button}
          >
            Randomize the order
          </button>
          <ConfirmButton
            label={`Delete ${pool.name}`}
            warning="Its coaches go back to having no pool."
            action={() => removePool(pool.id)}
          />
        </div>
      )}
      {problem}
    </div>
  );
}

function PoolDetails({ pool }: { pool: Pool }) {
  const { run, pending, problem } = useAct();
  const [name, setName] = useState(pool.name);
  const [when, setWhen] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-muted">
        Draft time: {pool.draft_at ? <LocalTime iso={pool.draft_at} /> : "not set"}. An admin starts
        the draft; it doesn&apos;t start by itself.
      </p>
      <div className="flex flex-wrap gap-2">
        <input
          aria-label={`Name of ${pool.name}`}
          value={name}
          maxLength={64}
          onChange={(e) => setName(e.target.value)}
          className={`${input} w-32`}
        />
        <input
          type="datetime-local"
          aria-label={`Draft time of ${pool.name}`}
          value={when}
          onChange={(e) => setWhen(e.target.value)}
          className={input}
        />
        <button
          type="button"
          disabled={pending || !name.trim() || (name.trim() === pool.name && !when)}
          // The time is typed in the Admin's own time zone; the server stores the moment.
          onClick={() =>
            run(() =>
              savePool(pool.id, name.trim(), when ? new Date(when).toISOString() : pool.draft_at),
            )
          }
          className={button}
        >
          Save
        </button>
      </div>
      {problem}
    </div>
  );
}
