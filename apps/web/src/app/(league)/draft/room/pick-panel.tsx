"use client";

import { useMemo, useState, useTransition } from "react";
import { Sprite } from "@/components/sprite";
import { TypeBadge } from "@/components/type-badge";
import { boardMons } from "@/lib/planner/board";
import { captainPoints, whyNotCaptain } from "@/lib/season/captains";
import type { Board, DraftCoach, DraftMon, DraftRoom, SeasonSettings } from "@/lib/season/types";
import { DraftBoard, type MonState } from "../draft-board";
import { MonButton, TILE_GRID } from "../mon-tile";

export function PickPanel({
  room,
  me,
  myTurn,
  mons,
  boards,
  byId,
  settings,
  pick,
}: {
  room: DraftRoom;
  me: DraftCoach | undefined;
  myTurn: boolean;
  mons: DraftMon[];
  boards: Board[];
  byId: Map<string, DraftMon>;
  settings: SeasonSettings;
  pick: (speciesId: string, teraCaptain: boolean) => Promise<string | null>;
}) {
  const [chosenId, setChosenId] = useState<string | null>(null);
  const [wantsTera, setWantsTera] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const takenBy = useMemo(
    () => new Map(room.coaches.flatMap((c) => c.roster.map((p) => [p.species_id, c.name]))),
    [room.coaches],
  );
  const most = me?.most_for_next_pick ?? 0;
  const draftable = useMemo(() => mons.filter((m) => m.points !== null && !m.banned), [mons]);
  // Someone else may have taken it while this Coach was deciding.
  const chosen = mons.find((m) => m.id === chosenId && !takenBy.has(m.id));

  const noCaptain = chosen && me ? whyNotCaptain(chosen, me, settings, byId) : null;
  const captain = wantsTera && noCaptain === null;
  const cost = captain ? chosen?.teraPoints : chosen?.points;

  const choose = (m: DraftMon) => {
    // The Tera choice belongs to the Pokémon it was made for.
    if (m.id !== chosenId) setWantsTera(false);
    setChosenId(m.id);
    setError(null);
  };
  const stateOf = (m: DraftMon): MonState => {
    const owner = takenBy.get(m.id);
    if (owner) return { refused: `drafted by ${owner}`, gone: true };
    if (m.points === null || m.banned) return { refused: "can't be drafted" };
    if (!me) return { refused: "you aren't in this draft" };
    if (m.points > most) return { refused: "more than you can spend on this pick" };
    return { chosen: m.id === chosenId };
  };

  return (
    <div className="space-y-4">
      <section aria-label="Available Pokémon" className="space-y-3">
        <h2 className="font-medium">
          Available Pokémon ({draftable.filter((m) => !takenBy.has(m.id)).length})
        </h2>
        <DraftBoard
          mons={draftable}
          stateOf={stateOf}
          onPick={choose}
          searchLabel="Search available Pokémon"
          canAfford={me && ((m) => !takenBy.has(m.id) && (m.points ?? 0) <= most)}
        />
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
              <ul className={TILE_GRID}>
                {boardMons(b.species, mons).map((m) => (
                  <li key={m.id}>
                    <MonButton
                      mon={m}
                      refused={stateOf(m).refused}
                      pressed={m.id === chosenId}
                      onClick={() => choose(m)}
                    />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}
      {me && (
        <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-lg border border-border bg-surface-2 p-3 text-sm">
          {chosen && (
            <span className="flex items-center gap-2">
              <Sprite id={chosen.sprite} size={48} />
              {chosen.types.map((t) => (
                <TypeBadge key={t} type={t} />
              ))}
            </span>
          )}
          <button
            type="button"
            disabled={!myTurn || !chosen || pending}
            onClick={() => {
              if (!chosen) return;
              start(async () => {
                const refused = await pick(chosen.id, captain);
                setError(refused);
                // They may have chosen their next one while this was on its way.
                if (!refused) setChosenId((now) => (now === chosen.id ? null : now));
              });
            }}
            className="rounded bg-accent px-4 py-1.5 font-medium text-background disabled:opacity-50"
          >
            {chosen ? `Draft ${chosen.name} for ${cost}` : "Choose a Pokémon"}
          </button>
          {chosen && settings.tera_captains > 0 && (
            <label className={`flex items-center gap-2 ${noCaptain ? "text-muted" : ""}`}>
              <input
                type="checkbox"
                checked={captain}
                disabled={noCaptain !== null || pending}
                onChange={(e) => setWantsTera(e.target.checked)}
              />
              {noCaptain
                ? `Not as a Tera Captain: ${noCaptain}`
                : `As a Tera Captain, for ${chosen.teraPoints}`}
            </label>
          )}
          <p className="w-full text-muted">
            {me.points_left} points left. You can spend up to {Math.max(0, most)} on your next pick
            and still fill your roster.
            {settings.tera_captains > 0 &&
              ` You have ${me.tera_captains.length} of ${settings.tera_captains} Tera Captains, using ${captainPoints(me, byId)} of ${settings.tera_budget} captain points.`}
            {!myTurn && " The button works on your turn."}
          </p>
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
