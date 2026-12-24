import { describe, expect, it } from "vitest";
import { advance, start, type Progress, type ProgressAction } from "./progress";
import type { PlayableLesson, PlayableOption } from "./types";

const option = (id: string, steps: number, best = false): PlayableOption => ({
  id,
  label: id,
  best,
  why: `${id} why`,
  opening: [],
  steps: Array.from({ length: steps }, (_, i) => ({ log: ["|"], note: `${id} ${i}` })),
});

const lesson: PlayableLesson = {
  id: "test",
  title: "Test",
  situation: "",
  question: "",
  takeaway: "",
  mistake: "bad",
  options: [option("bad", 2), option("meh", 1), option("good", 1, true)],
};

const run = (...actions: ProgressAction[]): Progress =>
  actions.reduce((progress, action) => advance(lesson, progress, action), start(lesson));

const mistake: ProgressAction[] = [
  { type: "watch" },
  { type: "done" },
  { type: "continue" },
  { type: "done" },
  { type: "continue" },
];

describe("a lesson's order", () => {
  it("shows the mistake first, pausing on a text box after every turn", () => {
    expect(run()).toMatchObject({ phase: "intro", option: "bad" });
    expect(run({ type: "watch" }, { type: "done" })).toMatchObject({ phase: "note", step: 0 });
    expect(run(...mistake.slice(0, 3))).toMatchObject({ phase: "playing", step: 1 });
    expect(run(...mistake)).toMatchObject({ phase: "why", option: "bad", seen: ["bad"] });
  });

  it("then rewinds and lets the learner play it", () => {
    const rewound = run(...mistake, { type: "rewind" });
    expect(rewound).toMatchObject({ phase: "choose", step: 0 });
    expect(advance(lesson, rewound, { type: "pick", option: "good" })).toMatchObject({
      phase: "playing",
      option: "good",
    });
  });

  it("doesn't offer a play that was already watched", () => {
    const rewound = run(...mistake, { type: "rewind" });
    expect(advance(lesson, rewound, { type: "pick", option: "bad" })).toEqual(rewound);
  });

  it("rewinds again after another wrong pick, and stops at the best play", () => {
    const toWhy: ProgressAction[] = [{ type: "done" }, { type: "continue" }];
    const second = run(...mistake, { type: "rewind" }, { type: "pick", option: "meh" }, ...toWhy, {
      type: "rewind",
    });
    expect(second).toMatchObject({ phase: "choose", seen: ["bad", "meh"] });
    const best = [{ type: "pick", option: "good" } as const, ...toWhy].reduce<Progress>(
      (progress, action) => advance(lesson, progress, action),
      second,
    );
    expect(best).toMatchObject({ phase: "why", option: "good" });
    expect(advance(lesson, best, { type: "rewind" })).toEqual(best);
  });

  it("ignores a late 'done' from the replay", () => {
    const rewound = run(...mistake, { type: "rewind" });
    expect(advance(lesson, rewound, { type: "done" })).toEqual(rewound);
  });
});
