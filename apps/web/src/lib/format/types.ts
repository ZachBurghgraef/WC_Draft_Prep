/**
 * A game format: which generation's data a Season plays with, and the battle shape.
 *
 * Formats are data on a Season, never hard-coded (core spec). Code that needs Pokémon data
 * takes a `GameFormat` instead of reaching for a generation itself, so tests can pass a small
 * fake (see `src/test/fake-format.ts`) and new formats plug in without touching callers.
 */

export type GameType = "singles" | "doubles";

export type StatId = "hp" | "atk" | "def" | "spa" | "spd" | "spe";

/** The slice of a Showdown species the site uses. */
export type FormatSpecies = {
  id: string;
  name: string;
  num: number;
  /** Id of its picture on Showdown, e.g. "rotom-wash". */
  sprite: string;
  types: readonly string[];
  /** The stats it battles with, so Terapagos has those of the form it takes on entering. */
  baseStats: Readonly<Record<StatId, number>>;
  abilities: readonly string[];
  evos: readonly string[];
  /** The one item it can hold, such as Ogerpon's masks. Null if it can hold any. */
  requiredItem: string | null;
  prevo: string | null;
  /** Showdown's tier label, e.g. "OU", "Illegal". */
  tier: string;
  /** Showdown's non-standard flag ("Past", "Future", "CAP", …), or null if standard. */
  isNonstandard: string | null;
};

/** An attacking type and its damage multipliers against each defending type. */
export type FormatType = {
  id: string;
  name: string;
  /** effectiveness[defendingType] = multiplier; missing means 1. */
  effectiveness: Readonly<Record<string, number>>;
};

/**
 * Kinds of move worked out from what the move does:
 * - `priority`: an attack that goes before normal moves.
 * - `boosting`: an attack that raises its user's own stats at least half the time.
 * - `weakening`: an attack that always lowers the target's Attack or Special Attack.
 * - `slowing`: any move that always lowers the target's Speed.
 */
export type MoveTrait = "priority" | "boosting" | "weakening" | "slowing";

export type FormatMove = {
  name: string;
  type: string;
  /** One plain sentence on what it does. */
  description: string;
  traits: readonly MoveTrait[];
  /** What it hits with, or null for a status move. */
  attack: FormatAttack | null;
  /** Share of its full health it can restore to its user each turn. Undefined for none. */
  heals?: number;
};

export type FormatAttack = {
  type: string;
  category: "Physical" | "Special";
  /** 0 when the power depends on the battle. */
  power: number;
  /** Chance that every hit lands, in percent. 100 also covers moves that can't miss. */
  accuracy: number;
  /** Fewest and most times it hits. */
  hits: readonly [number, number];
  /** The stats it uses, usually Attack against Defense or Special Attack against Special Defense. */
  attackStat: StatId;
  defenseStat: StatId;
  /**
   * Whether it can just be used each turn. Not so for moves that spend a turn, take the user down,
   * or only work in some situations, such as Hyper Beam, Explosion or Sucker Punch.
   */
  dependable: boolean;
};

/** Stages added to each stat, such as 2 Attack for Swords Dance. */
export type Boosts = Partial<Record<StatId, number>>;

/** One Pokémon's side of a damage calculation: level 100 with the best IVs. */
export type Fighter = {
  species: string;
  ability?: string;
  item?: string;
  nature: string;
  evs: Partial<Record<StatId, number>>;
  boosts?: Boosts;
  /** The type it has Terastallized into. */
  tera?: string;
  /** Share of its health left. Full without it. */
  hp?: number;
  /** As Showdown writes it: "brn", "par", "psn" or "tox". */
  status?: string;
};

export type GameFormat = {
  /** Stable id, e.g. "gen9-singles-6v6". */
  id: string;
  /** Display name. */
  name: string;
  /** Pokémon generation the data comes from. */
  gen: number;
  gameType: GameType;
  /** Pokémon brought to each battle. */
  teamSize: number;
  species(): readonly FormatSpecies[];
  types(): readonly FormatType[];
  moves(): readonly FormatMove[];
  /** A move by name, or undefined if this format doesn't have it. */
  move(name: string): FormatMove | undefined;
  /** Whether a species can have a move in this format, moves from its earlier stages included. */
  learns(species: string, move: string): Promise<boolean>;
  /** A type's damage multiplier once the defender's ability is counted. */
  withAbility(ability: string, attackingType: string, multiplier: number): number;
  /** The types a species can Terastallize into. Empty in formats without Terastallizing. */
  teraTypes(species: string): readonly string[];
  /** The types a Pokémon gets its same-type bonus on, and the types it defends with. */
  typesWithTera(
    species: FormatSpecies,
    tera?: string,
  ): { stab: readonly string[]; defending: readonly string[] };
  /**
   * The form a species fights in, which can have other stats and abilities. Terapagos changes as it
   * enters, and both it and Ogerpon change again when they Terastallize.
   */
  battleForm(species: FormatSpecies, tera?: string): FormatSpecies;
  /**
   * An attack as its user has it, once it is in its battle form. Tera Blast, Ivy Cudgel and Tera
   * Starstorm can change type.
   */
  attackOf(move: FormatMove, user: FormatSpecies, tera?: string): FormatAttack | null;
  /**
   * The stages a move always adds to its user's stats. Only counts the move's own effect, not what
   * an ability such as Contrary makes of it.
   */
  selfBoosts(move: FormatMove, user: FormatSpecies, tera?: string): Boosts;
  /** The berry that halves a super effective hit of this type, if there is one. */
  resistBerry(type: string): string | undefined;
  /**
   * The lowest and highest damage an attack can do, as a share of the target's full health. It
   * assumes no weather, terrain or critical hit, and the fewest hits the attacker can roll.
   */
  damage(attacker: Fighter, target: Fighter, move: string): { low: number; high: number };
  /** Its Speed right now, with its item, boosts and status counted. */
  speed(fighter: Fighter): number;
  /** The share of its health it gains (or loses, below 0) at the end of a turn from its item and
   * status. */
  endOfTurn(fighter: Fighter): number;
  /** A stat as this generation works it out, at level 100 with the best IVs. */
  calcStat(stat: StatId, base: number, evs: number, nature?: string): number;
};
