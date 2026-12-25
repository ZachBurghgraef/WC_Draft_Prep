import { TeamValidator } from "@pkmn/sim";
import { describe, expect, it } from "vitest";
import { getFormat } from "@/lib/format";
import { LESSONS } from ".";
import { playLesson, runOption, teamsFor, toSet } from "./simulate";
import type { LessonClaim } from "./types";

const format = getFormat();
const SEEDS = Array.from({ length: 60 }, (_, i) => i + 1);

type Health = { max: number; now: number };

/** What a battle log says about the lesson's claims. */
function readBattle(lines: string[]) {
  const health = new Map<string, Health>();
  const damage: { move: string; to: string; percent: number }[] = [];
  const fainted = new Set<string>();
  const immune = new Set<string>();
  let firstMover: string | undefined;
  let move = "";
  const nameOf = (slot = "") => slot.replace(/^p\d\w?: /, "");
  for (const line of lines) {
    const [, kind, who, what = "", third] = line.split("|");
    const name = nameOf(who);
    if (kind === "switch") {
      const [now = 0, max = 100] = (third ?? "").split(" ")[0]!.split("/").map(Number);
      health.set(name, { now, max });
    } else if (kind === "move") {
      firstMover ??= name;
      move = what;
    } else if (kind === "-damage") {
      const before = health.get(name);
      const now = Number.parseInt(what, 10);
      if (before && !third) {
        damage.push({ move, to: name, percent: ((before.now - now) / before.max) * 100 });
      }
      if (before) before.now = now;
    } else if (kind === "-heal") {
      const before = health.get(name);
      if (before) before.now = Number.parseInt(what, 10);
    } else if (kind === "faint") fainted.add(name);
    else if (kind === "-immune") immune.add(name);
  }
  return { damage, fainted, immune, firstMover };
}

function check(claim: LessonClaim, lines: string[]) {
  const battle = readBattle(lines);
  switch (claim.kind) {
    case "faints":
      return expect([...battle.fainted]).toContain(claim.species);
    case "survives":
      return expect([...battle.fainted]).not.toContain(claim.species);
    case "immune":
      return expect([...battle.immune]).toContain(claim.species);
    case "first":
      return expect(battle.firstMover).toBe(claim.species);
    case "damage": {
      const hits = battle.damage.filter((d) => d.move === claim.move && d.to === claim.to);
      expect(hits.length, `${claim.move} should hit ${claim.to}`).toBeGreaterThan(0);
      for (const hit of hits) {
        // A knockout only shows the health that was left, so it can't be above the range.
        if (!battle.fainted.has(claim.to)) {
          expect(hit.percent).toBeGreaterThanOrEqual(claim.min);
        }
        expect(hit.percent).toBeLessThanOrEqual(claim.max);
      }
    }
  }
}

describe("Learn lessons", () => {
  it("have unique ids", () => {
    expect(new Set(LESSONS.map((l) => l.id)).size).toBe(LESSONS.length);
  });

  describe.each(LESSONS.map((lesson) => [lesson.id, lesson] as const))("%s", (_, lesson) => {
    it("shows a mistake first and has one best play", () => {
      const mistake = lesson.options.find((o) => o.id === lesson.mistake);
      expect(mistake).toBeDefined();
      expect(mistake?.best).toBeFalsy();
      expect(lesson.options.filter((o) => o.best)).toHaveLength(1);
    });

    it("uses only Sets that are legal", () => {
      const validator = new TeamValidator(`gen${format.gen}anythinggoes`);
      for (const option of lesson.options) {
        const { you, foe } = teamsFor(lesson, option);
        for (const pokemon of [...you, ...foe]) {
          expect(validator.validateTeam([toSet(pokemon, format.gen)])).toBeNull();
        }
      }
    });

    it.each(lesson.options.map((o) => [o.id, o] as const))(
      "%s turns out as described, whatever the damage rolls",
      (_id, option) => {
        const runs = SEEDS.map((seed) => runOption(lesson, option, format, seed)).filter(
          (run) => !run.hadLuck,
        );
        expect(runs.length).toBeGreaterThan(5);
        for (const run of runs) {
          for (const claim of option.claims) check(claim, [...run.opening, ...run.turns.flat()]);
        }
      },
    );

    it("plays the same way every time, from the learner's side", () => {
      const played = playLesson(lesson, format);
      expect(playLesson(lesson, format)).toEqual(played);
      for (const option of played.options) {
        expect(option.steps.every((step) => step.log.length > 0 && step.note)).toBe(true);
      }
    });
  });
});
