import type { PlayableLesson, PlayableOption } from "./types";

/**
 * Where a learner is in a lesson: they watch the mistake, rewind, then pick a better play.
 * Pure, so the order of a lesson can be tested without a browser.
 */
export type Progress = {
  phase:
    /** The position and the question, before anything happens. */
    | "intro"
    /** The replay is running. */
    | "playing"
    /** Paused on the text box for the current step. */
    | "note"
    /** The play is over; the text box says why it worked or didn't. */
    | "why"
    /** Rewound to the start, waiting for a pick. */
    | "choose";
  option: string;
  step: number;
  /** Plays already watched, which can't be picked again. */
  seen: readonly string[];
};

export type ProgressAction =
  | { type: "watch" }
  | { type: "done" }
  | { type: "continue" }
  | { type: "rewind" }
  | { type: "pick"; option: string }
  | { type: "restart" };

export function start(lesson: PlayableLesson): Progress {
  return { phase: "intro", option: lesson.mistake, step: 0, seen: [] };
}

export function currentOption(lesson: PlayableLesson, progress: Progress): PlayableOption {
  const option = lesson.options.find((o) => o.id === progress.option);
  if (!option) throw new Error(`${lesson.id} has no option ${progress.option}`);
  return option;
}

export function advance(
  lesson: PlayableLesson,
  progress: Progress,
  action: ProgressAction,
): Progress {
  const { phase, step } = progress;
  switch (action.type) {
    case "watch":
      return phase === "intro" ? { ...progress, phase: "playing" } : progress;
    case "done":
      return phase === "playing" ? { ...progress, phase: "note" } : progress;
    case "continue": {
      if (phase !== "note") return progress;
      if (step + 1 < currentOption(lesson, progress).steps.length) {
        return { ...progress, phase: "playing", step: step + 1 };
      }
      return { ...progress, phase: "why", seen: [...progress.seen, progress.option] };
    }
    case "rewind":
      if (phase !== "why" || currentOption(lesson, progress).best) return progress;
      return { ...progress, phase: "choose", step: 0 };
    case "pick":
      if (phase !== "choose" || progress.seen.includes(action.option)) return progress;
      return { ...progress, phase: "playing", option: action.option, step: 0 };
    case "restart":
      return start(lesson);
  }
}
