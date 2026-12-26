"use client";

import { useCallback, useEffect, useState } from "react";
import { REPLAY_FRAME, type FrameEvent, type ReplaySpeed } from "@/components/battle-scene/frame";
import { useReplayFrame } from "@/components/battle-scene/use-replay-frame";

type Props = { id: string; log: string[]; turns: number };

const BUTTON =
  "rounded-md border border-border px-3 py-1.5 hover:border-accent/60 hover:bg-surface-2 disabled:opacity-50";

/** A finished Battle, to watch again. Showdown's scripts only load once someone asks for it. */
export function ReplayPlayer(props: Props) {
  const [open, setOpen] = useState(false);
  if (open) return <Player {...props} />;
  return (
    <button
      onClick={() => setOpen(true)}
      className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-background hover:opacity-90"
    >
      Watch the battle
    </button>
  );
}

function Player({ id, log, turns }: Props) {
  const [{ turn, playing, ended }, setAt] = useState({ turn: 0, playing: false, ended: false });
  const [speed, setSpeed] = useState<ReplaySpeed>("normal");
  const [side, setSide] = useState<"p1" | "p2">("p1");
  const onEvent = useCallback((event: FrameEvent) => {
    if (event.type === "at") setAt(event);
  }, []);
  const { frame, status, send } = useReplayFrame(onEvent);

  useEffect(() => {
    if (status !== "ready") return;
    send({ type: "load", id, log });
    send({ type: "resume" });
  }, [status, id, log, send]);

  const seek = (to: number) => send({ type: "seek", turn: to });
  const togglePlay = () => {
    if (ended) seek(0);
    send({ type: playing ? "pause" : "resume" });
  };

  return (
    <section aria-label="Battle replay" className="space-y-3 text-sm">
      {/* The scene is 16 by 9. The play-by-play gets the rest: 20rem beside it, or 14rem below. */}
      <div className="@container">
        <div className="relative h-[calc(56.25cqw+14rem)] overflow-hidden rounded-lg border border-border bg-surface @3xl:h-[calc((100cqw-20rem)*0.5625)]">
          <iframe
            ref={frame}
            title="Battle replay"
            sandbox="allow-scripts"
            srcDoc={REPLAY_FRAME}
            className="h-full w-full"
          />
          {status !== "ready" && (
            <p
              role="status"
              className="absolute inset-0 grid place-items-center bg-surface p-6 text-center text-muted"
            >
              {status === "loading"
                ? "Loading the battle…"
                : "The battle couldn't load from Pokémon Showdown. Reload the page to try again."}
            </p>
          )}
        </div>
      </div>
      <fieldset disabled={status !== "ready"} className="flex flex-wrap items-center gap-2">
        <legend className="sr-only">Replay controls</legend>
        <button onClick={togglePlay} className={`${BUTTON} w-24`}>
          {playing ? "Pause" : ended ? "Play again" : "Play"}
        </button>
        <button onClick={() => seek(turn - 1)} disabled={turn === 0} className={BUTTON}>
          Previous turn
        </button>
        <button
          onClick={() => seek(turn < turns ? turn + 1 : Infinity)}
          disabled={ended}
          className={BUTTON}
        >
          Next turn
        </button>
        <label className="flex min-w-60 flex-1 items-center gap-2">
          <span className="sr-only">Turn</span>
          <input
            type="range"
            min={0}
            max={turns}
            value={turn}
            onChange={(e) => seek(Number(e.target.value))}
            className="min-w-0 flex-1 accent-accent"
          />
          <span className="text-muted tabular-nums">
            {turn === 0 ? "Start" : `Turn ${turn}`} of {turns}
          </span>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-muted">Speed</span>
          <select
            value={speed}
            onChange={(e) => {
              const chosen = e.target.value as ReplaySpeed;
              setSpeed(chosen);
              send({ type: "speed", speed: chosen });
            }}
            className="rounded-md border border-border bg-surface px-2 py-1.5"
          >
            <option value="slow">Slow</option>
            <option value="normal">Normal</option>
            <option value="fast">Fast</option>
          </select>
        </label>
        <button
          onClick={() => {
            const other = side === "p1" ? "p2" : "p1";
            setSide(other);
            send({ type: "side", side: other });
          }}
          className={BUTTON}
        >
          Switch sides
        </button>
      </fieldset>
    </section>
  );
}
