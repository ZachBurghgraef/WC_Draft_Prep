import type { StatId } from "@/lib/format";

/** What the search needs to know about Pokémon beyond their name, types and points. */
export interface SearchFacts {
  /** The kinds of move to choose from. */
  groups: { title: string; kinds: MoveKind[] }[];
  /** By species id. */
  mons: Record<string, MonFacts>;
}

export interface MoveKind {
  id: string;
  label: string;
  /** A few words on the job it does. */
  tag?: string;
}

export interface MonFacts {
  baseStats: Readonly<Record<StatId, number>>;
  /** What it has of each kind of move, by the kind's id. */
  has: Record<string, string[]>;
}

/** For `second`: Pokémon with only the first type. */
export const NO_SECOND_TYPE = "none";

/** What a Coach is looking for. A Pokémon must have all of it. */
export interface Wanted {
  /** The other type beside the first, `NO_SECOND_TYPE`, or "" for any. */
  second: string;
  /** The lowest base stat they'd take. */
  atLeast: Partial<Record<StatId, number>>;
  /** Ids of kinds of move. */
  kinds: string[];
}

export const ANYTHING: Wanted = { second: "", atLeast: {}, kinds: [] };

export const STATS: readonly { id: StatId; label: string; name: string }[] = [
  { id: "hp", label: "HP", name: "HP" },
  { id: "atk", label: "Atk", name: "Attack" },
  { id: "def", label: "Def", name: "Defense" },
  { id: "spa", label: "SpA", name: "Special Attack" },
  { id: "spd", label: "SpD", name: "Special Defense" },
  { id: "spe", label: "Spe", name: "Speed" },
];

/** Whether a Pokémon has both types, in either order. "" stands for any type. */
export function hasTypes(types: readonly string[], first: string, second: string): boolean {
  if (first && !types.includes(first)) return false;
  if (!first || !second) return true;
  return second === NO_SECOND_TYPE ? types.length === 1 : types.includes(second);
}

/** The types that some Pokémon has beside this one, by name. */
export function typesBeside(mons: readonly { types: readonly string[] }[], first: string) {
  const beside = mons.flatMap(({ types }) => (types.includes(first) ? types : []));
  return [...new Set(beside)].filter((type) => type !== first).sort();
}

const statsAsked = ({ atLeast }: Wanted) => STATS.filter(({ id }) => atLeast[id] !== undefined);

/** Whether any kind of move or base stat is asked for. */
export const asksForMore = (wanted: Wanted) => wanted.kinds.length + statsAsked(wanted).length > 0;

/** Why a Pokémon fits: its stats and moves that were asked for. Null if it doesn't. */
export function fits(facts: MonFacts | undefined, wanted: Wanted): string[] | null {
  if (!asksForMore(wanted)) return [];
  if (!facts) return null;
  const { atLeast, kinds } = wanted;
  const asked = statsAsked(wanted);
  const enough = asked.every(({ id }) => facts.baseStats[id] >= (atLeast[id] ?? 0));
  if (!enough || !kinds.every((kind) => facts.has[kind])) return null;
  return [
    ...asked.map(({ id, label }) => `${facts.baseStats[id]} ${label}`),
    ...new Set(kinds.flatMap((kind) => facts.has[kind] ?? [])),
  ];
}
