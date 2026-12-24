"use client";

import { useMemo, useState, useTransition } from "react";
import { Sprite } from "@/components/sprite";
import { boardMons } from "@/lib/planner/board";
import { byPrice } from "@/lib/season/trades";
import type { Board, DraftCoach, DraftMon, DraftRoom } from "@/lib/season/types";
import { MonPicker } from "../mon-picker";
import { MonButton, TILE_GRID } from "../mon-tile";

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
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const takenBy = useMemo(
    () => new Map(room.coaches.flatMap((c) => c.roster.map((p) => [p.species_id, c.name]))),
    [room.coaches],
  );
  const most = me?.most_for_next_pick ?? 0;
  const available = useMemo(() => byPrice(mons).filter((m) => !takenBy.has(m.id)), [mons, takenBy]);
  // Someone else may have taken it while this Coach was deciding.
  const chosen = mons.find((m) => m.id === chosenId && !takenBy.has(m.id));

  const choose = (id: string) => {
    setChosenId(id);
    setError(null);
  };
  const tile = (m: DraftMon, refused?: string) => (
    <li key={m.id}>
      <MonButton
        mon={m}
        refused={refused}
        disabled={!me || (m.points ?? 0) > most}
        pressed={m.id === chosenId}
        onClick={() => choose(m.id)}
      />
    </li>
  );

  return (
    <div className="space-y-4">
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <MonPicker
          title="Available Pokémon"
          mons={available}
          most={me && most}
          chosenId={chosenId}
          onChoose={choose}
        />
        {me && (
          <section aria-label="Your boards" className="space-y-3">
            <h2 className="font-medium">Your planner boards</h2>
            {boards.length === 0 && (
              <p className="text-sm text-muted">Boards you save in the planner show up here.</p>
            )}
            {boards.map((b) => (
              <div key={b.id} className="space-y-1">
                <h3 className="text-sm text-muted">{b.name}</h3>
                <ul className={TILE_GRID}>
                  {boardMons(b.species, mons).map((m) => {
                    const owner = takenBy.get(m.id);
                    if (owner) return tile(m, `taken by ${owner}`);
                    return tile(m, m.points === null || m.banned ? "can't be drafted" : undefined);
                  })}
                </ul>
              </div>
            ))}
          </section>
        )}
      </div>
      {me && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 p-3 text-sm">
          {chosen && <Sprite id={chosen.sprite} size={48} />}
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
    </div>
  );
}
