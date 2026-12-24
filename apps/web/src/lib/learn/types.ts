import type { StatId } from "@/lib/format";
import type { SpeedRow } from "@/lib/speed";

/**
 * A Learn lesson: one battle position, a few plays, and what each one leads to.
 *
 * Lessons only describe positions and choices. What happens is worked out by Showdown's
 * simulator (`simulate.ts`), so a lesson can't claim an outcome the game doesn't produce.
 */

/** One Pokémon in a lesson. Anything left out gets a plain default (see `simulate.ts`). */
export type LessonPokemon = {
  species: string;
  moves: readonly string[];
  item?: string;
  ability?: string;
  nature?: string;
  evs?: Partial<Record<StatId, number>>;
  teraType?: string;
  /** Percentage of its health it starts with. */
  health?: number;
};

export type LessonField = {
  weather?: "sunnyday" | "raindance" | "sandstorm" | "snowscape";
  terrain?: "electricterrain" | "grassyterrain" | "psychicterrain" | "mistyterrain";
  /** Stealth Rock on the learner's side. */
  stealthRock?: boolean;
};

/**
 * What both sides do, in Showdown's choice syntax ("move earthquake", "switch Corviknight").
 * Leave a side out when it has nothing to choose, such as after the other side's Pokémon faints.
 */
export type LessonTurn = {
  you?: string;
  foe?: string;
  /** Text box shown when the replay pauses after this turn. */
  note: string;
};

/** A statement in the lesson's text that the tests check against the simulator. */
export type LessonClaim =
  | { kind: "damage"; move: string; to: string; min: number; max: number }
  | { kind: "faints" | "survives"; species: string }
  | { kind: "immune"; species: string }
  | { kind: "first"; species: string };

export type LessonOption = {
  id: string;
  label: string;
  best?: boolean;
  /** Changes to the learner's lead for this option, e.g. the item being compared. */
  lead?: Partial<LessonPokemon>;
  /** Replaces a whole team when the option isn't about the same Pokémon. */
  you?: readonly LessonPokemon[];
  foe?: readonly LessonPokemon[];
  turns: readonly LessonTurn[];
  /** Why this option works or doesn't. */
  why: string;
  claims: readonly LessonClaim[];
};

export type LessonGroup = "strategy" | "items";

export type Lesson = {
  id: string;
  group: LessonGroup;
  title: string;
  /** One line for the list of lessons. */
  summary: string;
  situation: string;
  question: string;
  /** Your team and theirs; the first of each starts in battle. */
  you: readonly LessonPokemon[];
  foe: readonly LessonPokemon[];
  field?: LessonField;
  /** Show how fast both leads can be, for lessons about who moves first. */
  speedChart?: boolean;
  /** The option shown first, as the mistake. */
  mistake: string;
  options: readonly LessonOption[];
  takeaway: string;
};

/** A stretch of battle log to animate, then a text box to pause on. */
export type ReplayStep = { log: readonly string[]; note: string };

/** What the page needs to play one option. */
export type PlayableOption = {
  id: string;
  label: string;
  best: boolean;
  why: string;
  /** Sets the scene; the same moment for every option, so the replay can rewind to it. */
  opening: readonly string[];
  steps: readonly ReplayStep[];
  /** How fast both leads can be, and how fast they are in this option. */
  speeds?: readonly SpeedRow[];
};

export type PlayableLesson = {
  id: string;
  title: string;
  situation: string;
  question: string;
  takeaway: string;
  mistake: string;
  options: readonly PlayableOption[];
};
