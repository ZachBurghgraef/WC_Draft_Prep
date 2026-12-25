import type { LessonPokemon } from "../types";

type Spread = Pick<LessonPokemon, "evs" | "nature">;

/** The usual EV spreads the lessons use, so each position reads as species, moves and role. */
export const FAST_PHYSICAL: Spread = { evs: { hp: 4, atk: 252, spe: 252 }, nature: "Jolly" };
export const FAST_SPECIAL: Spread = { evs: { hp: 4, spa: 252, spe: 252 }, nature: "Timid" };
export const STRONG_PHYSICAL: Spread = { evs: { hp: 4, atk: 252, spe: 252 }, nature: "Adamant" };
export const STRONG_SPECIAL: Spread = { evs: { hp: 4, spa: 252, spe: 252 }, nature: "Modest" };
export const BULKY_ATTACKER: Spread = { evs: { hp: 252, atk: 252 }, nature: "Adamant" };
export const PHYSICAL_WALL: Spread = { evs: { hp: 252, def: 252 }, nature: "Impish" };
export const SPECIAL_WALL: Spread = { evs: { hp: 252, spd: 252 }, nature: "Careful" };
