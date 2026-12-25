"use client";

import Link from "next/link";
import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import { SpeedChart } from "@/components/speed-chart";
import { advance, currentOption, start } from "@/lib/learn/progress";
import type { PlayableLesson, PlayableOption } from "@/lib/learn/types";
import { isFrameEvent, REPLAY_FRAME, type FrameCommand } from "./replay-frame";

/** How long to wait for Showdown's scripts before carrying on with the text alone. */
const LOAD_TIMEOUT_MS = 15_000;

const primary =
  "rounded-md bg-accent px-4 py-2 text-sm font-medium text-background hover:opacity-90 disabled:opacity-50";
const secondary =
  "rounded-md border border-border px-4 py-2 text-sm hover:border-accent/60 hover:bg-surface-2";

type Props = {
  lesson: PlayableLesson;
  next: { id: string; title: string } | null;
};

export function LessonPlayer({ lesson, next }: Props) {
  const [progress, dispatch] = useReducer(
    (state: ReturnType<typeof start>, action: Parameters<typeof advance>[2]) =>
      advance(lesson, state, action),
    lesson,
    start,
  );
  const [replay, setReplay] = useState<"loading" | "ready" | "unavailable">("loading");
  const [paused, setPaused] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const { phase, step } = progress;
  const option = currentOption(lesson, progress);
  const current = option.steps[step];

  const send = useCallback((command: FrameCommand) => {
    // The sandboxed frame has no origin to name, and nothing here is private.
    frame.current?.contentWindow?.postMessage(command, "*");
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frame.current?.contentWindow || !isFrameEvent(event.data)) return;
      if (event.data.type === "ready") setReplay("ready");
      else dispatch({ type: "done" });
    };
    window.addEventListener("message", onMessage);
    // With Showdown's scripts cached, the frame can be ready before this page is.
    send({ type: "hello" });
    const timer = setTimeout(
      () => setReplay((state) => (state === "loading" ? "unavailable" : state)),
      LOAD_TIMEOUT_MS,
    );
    return () => {
      window.removeEventListener("message", onMessage);
      clearTimeout(timer);
    };
  }, [send]);

  // Back to the start of the play whenever one is about to begin.
  const atStart = phase === "intro" || phase === "choose" || (phase === "playing" && step === 0);
  useEffect(() => {
    if (replay === "ready" && atStart) send({ type: "show", log: option.opening });
  }, [replay, atStart, option, send]);

  useEffect(() => {
    if (phase !== "playing" || !current) return;
    if (replay === "ready") send({ type: "play", log: current.log });
    else if (replay === "unavailable") dispatch({ type: "done" });
  }, [replay, phase, current, send]);

  const togglePause = () => {
    send({ type: paused ? "resume" : "pause" });
    setPaused(!paused);
  };

  const isMistake = option.id === lesson.mistake;
  const heading = isMistake ? "The mistake" : option.best ? "The better play" : "Your play";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,640px)_minmax(18rem,1fr)]">
      <div className="space-y-2">
        <div className="relative aspect-video overflow-hidden rounded-lg border border-border bg-surface">
          <iframe
            ref={frame}
            title="Battle replay"
            sandbox="allow-scripts"
            srcDoc={REPLAY_FRAME}
            className="h-full w-full"
          />
          {replay !== "ready" && (
            <p className="absolute inset-0 grid place-items-center bg-surface p-6 text-center text-sm text-muted">
              {replay === "loading"
                ? "Loading the replay…"
                : "The replay couldn't load from Pokémon Showdown. You can still play the lesson with the text."}
            </p>
          )}
        </div>
        <div className="flex h-9 items-center justify-between text-sm text-muted">
          <span>
            {phase === "intro" || phase === "choose" ? "" : `${heading}: ${option.label}`}
          </span>
          {phase === "playing" && replay === "ready" && (
            <button onClick={togglePause} className="hover:text-foreground">
              {paused ? "Resume" : "Pause"}
            </button>
          )}
        </div>
      </div>

      <div
        aria-live="polite"
        className="flex flex-col gap-4 self-start rounded-lg border border-border bg-surface p-5"
      >
        {phase === "intro" && (
          <>
            <p className="text-sm leading-6">{lesson.situation}</p>
            <LessonSpeeds option={option} />
            <p className="text-sm text-muted">
              First, watch what goes wrong with: <strong>{option.label}</strong>
            </p>
            <button
              onClick={() => dispatch({ type: "watch" })}
              disabled={replay === "loading"}
              className={`${primary} self-start`}
            >
              Watch the mistake
            </button>
          </>
        )}

        {phase === "playing" && <p className="text-sm text-muted">Watch the turn play out…</p>}

        {phase === "note" && current && (
          <>
            <p className="leading-7">{current.note}</p>
            <LessonSpeeds option={option} played />
            <button
              onClick={() => dispatch({ type: "continue" })}
              className={`${primary} self-start`}
            >
              Continue
            </button>
          </>
        )}

        {phase === "why" && (
          <>
            <h2 className={`font-medium ${option.best ? "text-emerald-400" : "text-red-400"}`}>
              {option.best ? "That's the better play" : isMistake ? "What went wrong" : "Not quite"}
            </h2>
            <p className="text-sm leading-6">{option.why}</p>
            <LessonSpeeds option={option} played showPlusOne={option.best} />
            {option.best ? (
              <>
                <p className="border-l-2 border-accent pl-3 text-sm leading-6">{lesson.takeaway}</p>
                <div className="flex flex-wrap gap-2">
                  {next && (
                    <Link href={`/learn/${next.id}`} className={primary}>
                      Next: {next.title}
                    </Link>
                  )}
                  <button onClick={() => dispatch({ type: "restart" })} className={secondary}>
                    Play again
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => dispatch({ type: "rewind" })}
                className={`${primary} self-start`}
              >
                Rewind and play it yourself
              </button>
            )}
          </>
        )}

        {phase === "choose" && (
          <>
            <p className="text-sm leading-6">{lesson.situation}</p>
            <LessonSpeeds option={option} />
            <h2 className="font-medium">Your turn. {lesson.question}</h2>
            <ul className="space-y-2">
              {lesson.options.map((o) => {
                const seen = progress.seen.includes(o.id);
                return (
                  <li key={o.id}>
                    <button
                      disabled={seen}
                      onClick={() => {
                        setPaused(false);
                        dispatch({ type: "pick", option: o.id });
                      }}
                      className={`${secondary} w-full text-left disabled:cursor-not-allowed disabled:text-muted disabled:line-through disabled:hover:border-border disabled:hover:bg-transparent`}
                    >
                      {o.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

/**
 * How fast both leads can be. The learner always knows their own Speed, but only finds out the
 * opponent's once the turn has played.
 */
function LessonSpeeds({
  option,
  played = false,
  showPlusOne = false,
}: {
  option: PlayableOption;
  played?: boolean;
  showPlusOne?: boolean;
}) {
  if (!option.speeds) return null;
  const rows = option.speeds.map((row) =>
    row.side === "you" || played ? row : { ...row, current: undefined },
  );
  const yours = rows.find((row) => row.side === "you");
  return (
    <SpeedChart
      rows={rows}
      showPlusOne={showPlusOne}
      boostMenu={false}
      line={yours?.current?.speed}
    />
  );
}
