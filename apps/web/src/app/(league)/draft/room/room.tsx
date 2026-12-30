"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { Sprite } from "@/components/sprite";
import { LocalTime } from "@/components/local-time";
import type { Board, DraftCoach, DraftMon, DraftRoom, SeasonSettings } from "@/lib/season/types";
import { makePick, runDraft, type DraftStep } from "./actions";
import { PickPanel } from "./pick-panel";
import { TeraCaptains } from "./tera-captains";
import { useLiveRoom } from "./use-live-room";

export function Room({
  initial,
  settings,
  mons,
  boards,
}: {
  initial: DraftRoom;
  settings: SeasonSettings;
  mons: DraftMon[];
  boards: Board[];
}) {
  const { room, endsAt, connected } = useLiveRoom(initial);
  const byId = useMemo(() => new Map(mons.map((m) => [m.id, m])), [mons]);
  const me = room.coaches.find((c) => c.slot_id === room.my_slot_id);
  const myTurn = room.status === "live" && room.turn?.slot_id === room.my_slot_id;

  useEffect(() => {
    if (!myTurn) return;
    const before = document.title;
    document.title = "Your pick! Draft Board";
    return () => {
      document.title = before;
    };
  }, [myTurn]);

  return (
    <div className="space-y-6">
      {!connected && (
        <p role="alert" className="text-sm text-red-400">
          Lost the connection to the draft. Trying again…
        </p>
      )}
      <Status room={room} endsAt={endsAt} myTurn={myTurn} />
      {room.am_admin && <AdminControls room={room} />}
      {room.status === "done" && me && me.current.length > 0 && (
        <TeraCaptains
          key={(me.upcoming_captains ?? me.tera_captains).join()}
          poolId={room.pool_id}
          me={me}
          settings={settings}
          byId={byId}
        />
      )}
      <Rosters room={room} settings={settings} byId={byId} />
      {room.status !== "done" && (
        <PickPanel
          room={room}
          me={me}
          myTurn={myTurn}
          mons={mons}
          boards={boards}
          byId={byId}
          settings={settings}
          pick={(id, captain) => makePick(room.pool_id, id, captain)}
        />
      )}
    </div>
  );
}

const nameIn = (room: DraftRoom, slot: number) =>
  room.coaches.find((c) => c.slot_id === slot)?.name ?? "?";

function Status({
  room,
  endsAt,
  myTurn,
}: {
  room: DraftRoom;
  endsAt: number | null;
  myTurn: boolean;
}) {
  if (room.status === "waiting") {
    return (
      <p className="text-sm text-muted">
        {room.pool_name} hasn&apos;t started drafting.{" "}
        {room.draft_at && (
          <>
            It&apos;s planned for <LocalTime iso={room.draft_at} />.
          </>
        )}{" "}
        This page opens the draft by itself when it starts.
      </p>
    );
  }
  if (room.status === "done" || !room.turn) {
    return <p className="font-medium">The {room.pool_name} draft is finished.</p>;
  }
  const { turn } = room;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-4 rounded-lg border p-4 ${
        myTurn ? "border-accent bg-accent/10" : "border-border bg-surface"
      }`}
    >
      <div aria-live="polite">
        <p className="text-lg font-semibold">
          {myTurn ? "Your pick" : `${nameIn(room, turn.slot_id)} is picking`}
          {turn.picks_left > 1 && ` (${turn.picks_left} picks this turn)`}
        </p>
        <p className="text-sm text-muted">
          {room.can_finish ? "Catch-up picks" : `Round ${turn.round}`}
          {room.up_next.length > 0 &&
            ` · Next: ${room.up_next.map((s) => nameIn(room, s)).join(", ")}`}
        </p>
        {room.status === "paused" && (
          <p className="text-sm text-accent">
            Paused.{" "}
            {room.pause_reason === "nobody-picking" &&
              "Every coach's timer ran out, so an admin needs to resume it."}
          </p>
        )}
      </div>
      {room.status === "paused" ? (
        <Clock seconds={room.seconds_left ?? 0} />
      ) : (
        endsAt !== null && <Countdown endsAt={endsAt} />
      )}
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(tick);
  }, []);
  return <Clock seconds={Math.max(0, Math.ceil((endsAt - now) / 1000))} />;
}

function Clock({ seconds }: { seconds: number }) {
  const text = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <p
      role="timer"
      aria-label="Pick timer"
      className={`text-3xl font-semibold tabular-nums ${seconds <= 30 ? "text-red-400" : ""}`}
    >
      {text}
    </p>
  );
}

function AdminControls({ room }: { room: DraftRoom }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const button = (step: DraftStep, label: string) => (
    <button
      type="button"
      disabled={pending}
      onClick={() => start(async () => setError(await runDraft(room.pool_id, step)))}
      className="rounded border border-border bg-surface px-3 py-1.5 hover:bg-surface-2 disabled:opacity-50"
    >
      {label}
    </button>
  );
  const started = room.status !== "waiting";
  const something = room.last_was_skip || room.coaches.some((c) => c.roster.length > 0);
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted">Admin:</span>
        {!started && button("start", "Start the draft")}
        {room.status === "live" && button("pause", "Pause")}
        {room.status === "paused" && button("resume", "Resume")}
        {started &&
          something &&
          button("undo", room.last_was_skip ? "Undo skip" : "Undo last pick")}
        {room.can_finish && button("finish", "End without the missing picks")}
      </div>
      {error && (
        <p role="alert" className="text-red-400">
          {error}
        </p>
      )}
    </div>
  );
}

function Rosters({
  room,
  settings,
  byId,
}: {
  room: DraftRoom;
  settings: SeasonSettings;
  byId: Map<string, DraftMon>;
}) {
  const rounds = Array.from({ length: settings.roster_size }, (_, i) => i);
  const cell = (coach: DraftCoach, index: number) => {
    const pick = coach.roster[index];
    if (!pick) return <span className="text-muted">–</span>;
    const mon = byId.get(pick.species_id);
    const captain = coach.tera_captains.includes(pick.species_id);
    return (
      <span className="flex items-center gap-2">
        <Sprite id={mon?.sprite ?? pick.species_id} size={34} />
        <span>
          {mon?.name ?? pick.species_id}{" "}
          <span className="text-muted tabular-nums">
            {captain ? (mon?.teraPoints ?? pick.points) : pick.points}
          </span>
          {pick.catch_up && <span className="text-muted"> (catch-up)</span>}
          {captain && <span className="text-accent"> Tera</span>}
        </span>
      </span>
    );
  };
  const traded = room.coaches.some(
    (c) => c.current.map((p) => p.species_id).join() !== c.roster.map((p) => p.species_id).join(),
  );
  return (
    <>
      {traded && (
        <p className="text-sm text-muted">
          This is how the draft went. Coaches have made free agent trades since, so the league page
          has the rosters as they are now.
        </p>
      )}
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table aria-label="Rosters" className="w-full text-sm">
          <thead className="text-left">
            <tr className="border-b border-border">
              <th className="px-3 py-2 font-medium text-muted">Round</th>
              {room.coaches.map((c) => (
                <th
                  key={c.slot_id}
                  className={`px-3 py-2 font-medium whitespace-nowrap ${
                    room.turn?.slot_id === c.slot_id ? "text-accent" : ""
                  }`}
                >
                  {c.name}
                  {c.slot_id === room.my_slot_id && " (you)"}
                  <span className="block font-normal text-muted tabular-nums">
                    {c.points_left} points left
                    {c.owed > 0 && room.status !== "done" && ` · owes ${c.owed}`}
                  </span>
                  {settings.tera_captains > 0 && (
                    <span className="block font-normal text-muted tabular-nums">
                      {c.tera_captains.length} of {settings.tera_captains} Tera Captains
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rounds.map((i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <td className="px-3 py-1.5 text-muted tabular-nums">{i + 1}</td>
                {room.coaches.map((c) => (
                  <td key={c.slot_id} className="px-3 py-1 whitespace-nowrap">
                    {cell(c, i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
