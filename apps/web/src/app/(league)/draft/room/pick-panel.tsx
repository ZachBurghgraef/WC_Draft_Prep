"use client";

import { useMemo, useState, useTransition } from "react";
import { boardMons } from "@/lib/planner/board";
import type { Board, DraftCoach, DraftMon, DraftRoom } from "@/lib/season/types";

const SHOWN = 60;

export function PickPanel({
  room,
  me,
  myTurn,
  mons,
  boards,
  pick,
}: {
  room: DraftRoom;
  me: DraftCoach | undefined;
  myTurn: boolean;
  mons: DraftMon[];
  boards: Board[];
  pick: (speciesId: string) => Promise<string | null>;
}) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [affordable, setAffordable] = useState(false);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const takenBy = useMemo(
    () => new Map(room.coaches.flatMap((c) => c.roster.map((p) => [p.species_id, c.name]))),
    [room.coaches],
  );
  const most = me?.most_for_next_pick ?? 0;
  const types = useMemo(() => [...new Set(mons.flatMap((m) => m.types))].sort(), [mons]);
  const draftable = useMemo(
    () =>
      mons
        .filter((m) => m.points !== null && !m.banned)
        .sort((a, b) => (b.points ?? 0) - (a.points ?? 0) || a.name.localeCompare(b.name)),
    [mons],
  );
  const wanted = query.trim().toLowerCase();
  const left = draftable.filter(
    (m) =>
      !takenBy.has(m.id) &&
      m.name.toLowerCase().includes(wanted) &&
      (!type || m.types.includes(type)) &&
      (!affordable || (m.points ?? 0) <= most),
  );
  // Someone else may have taken it while this Coach was deciding.
  const chosen = mons.find((m) => m.id === chosenId && !takenBy.has(m.id));

  const row = (m: DraftMon, note?: string) => (
    <li key={m.id}>
      <button
        type="button"
        disabled={!me || note !== undefined || (m.points ?? 0) > most}
        aria-pressed={m.id === chosenId}
        onClick={() => {
          setChosenId(m.id);
          setError(null);
        }}
        className={`flex w-full items-baseline justify-between gap-3 px-3 py-1.5 text-left hover:bg-surface-2 disabled:opacity-40 ${
          m.id === chosenId ? "bg-surface-2 text-accent" : ""
        }`}
      >
        <span>
          {m.name} <span className="text-muted">{note ?? m.types.join(" / ")}</span>
        </span>
        <span className="tabular-nums">{m.points ?? "–"}</span>
      </button>
    </li>
  );

  return (
    <div className="space-y-4">
      {me && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 p-3 text-sm">
          <button
            type="button"
            disabled={!myTurn || !chosen || pending}
            onClick={() => {
              if (!chosen) return;
              start(async () => {
                const refused = await pick(chosen.id);
                setError(refused);
                if (!refused) setChosenId(null);
              });
            }}
            className="rounded bg-accent px-4 py-1.5 font-medium text-background disabled:opacity-50"
          >
            {chosen ? `Draft ${chosen.name} for ${chosen.points}` : "Choose a Pokémon"}
          </button>
          <span className="text-muted">
            {me.points_left} points left. You can spend up to {Math.max(0, most)} on your next pick
            and still fill your roster.
            {!myTurn && " The button works on your turn."}
          </span>
          {error && (
            <p role="alert" className="w-full text-red-400">
              {error}
            </p>
          )}
        </div>
      )}
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <section aria-label="Available Pokémon" className="space-y-3">
          <h2 className="font-medium">Available Pokémon ({left.length})</h2>
          <div className="flex flex-wrap gap-3 text-sm">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search available Pokémon"
              placeholder="Search"
              className="rounded border border-border bg-surface px-3 py-1.5"
            />
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              aria-label="Type"
              className="rounded border border-border bg-surface px-3 py-1.5"
            >
              <option value="">Any type</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
            {me && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={affordable}
                  onChange={(e) => setAffordable(e.target.checked)}
                />
                Only what I can afford
              </label>
            )}
          </div>
          <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
            {left.slice(0, SHOWN).map((m) => row(m))}
          </ul>
          {left.length > SHOWN && (
            <p className="text-sm text-muted">
              Showing the first {SHOWN}. Search or pick a type to see others.
            </p>
          )}
        </section>
        {me && (
          <section aria-label="Your boards" className="space-y-3">
            <h2 className="font-medium">Your planner boards</h2>
            {boards.length === 0 && (
              <p className="text-sm text-muted">Boards you save in the planner show up here.</p>
            )}
            {boards.map((b) => (
              <div key={b.id} className="space-y-1">
                <h3 className="text-sm text-muted">{b.name}</h3>
                <ul className="divide-y divide-border rounded-lg border border-border bg-surface text-sm">
                  {boardMons(b.species, mons).map((m) => {
                    const owner = takenBy.get(m.id);
                    if (owner) return row(m, `taken by ${owner}`);
                    return row(m, m.points === null || m.banned ? "can't be drafted" : undefined);
                  })}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
