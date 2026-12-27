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
  /** Every ability it could have. */
  abilities: readonly string[];
  /** What it has of each kind of move, by the kind's id. */
  has: Record<string, string[]>;
}

/** The choice, among types, of Pokémon with only one type. */
export const ONE_TYPE = "One type only";

export const COMPARISONS = ["greater than", "at least", "at most", "less than"] as const;

/** Such as base HP greater than 80. */
export interface StatRule {
  stat: StatId;
  comparison: (typeof COMPARISONS)[number];
  /** Null until the Coach enters one. */
  value: number | null;
}

export const NEW_RULE: StatRule = { stat: "hp", comparison: "greater than", value: null };

/** Several things to choose from in one filter. */
interface Choice {
  chosen: string[];
  /** Whether a Pokémon needs all of them, or any one. */
  every: boolean;
}

/** One block of the search. A Pokémon must fit every block. */
export type Filter =
  | ({ kind: "types" } & Choice)
  /** `group` is a title in `SearchFacts.groups`, and `chosen` has ids of its kinds of move. */
  | ({ kind: "moves"; group: string } & Choice)
  | ({ kind: "abilities" } & Choice)
  | { kind: "stats"; rules: StatRule[] }
  | { kind: "affordable" };

/** A block as it is when a Coach adds it. It lets everyone through until they choose something. */
export function newFilter(kind: Filter["kind"], group = ""): Filter {
  switch (kind) {
    case "types":
      return { kind, chosen: [], every: true }; // two types make a combo
    case "moves":
      return { kind, group, chosen: [], every: false };
    case "stats":
      return { kind, rules: [NEW_RULE] };
    case "abilities":
      return { kind, chosen: [], every: false }; // it only has one at a time
    case "affordable":
      return { kind };
  }
}

/** Tells blocks apart: there is one of each kind, and one for each group of moves. */
export const filterKey = (filter: Filter) =>
  filter.kind === "moves" ? `moves ${filter.group}` : filter.kind;

export const STATS: readonly { id: StatId; label: string; name: string }[] = [
  { id: "hp", label: "HP", name: "HP" },
  { id: "atk", label: "Atk", name: "Attack" },
  { id: "def", label: "Def", name: "Defense" },
  { id: "spa", label: "SpA", name: "Special Attack" },
  { id: "spd", label: "SpD", name: "Special Defense" },
  { id: "spe", label: "Spe", name: "Speed" },
];

/** A Pokémon as the search sees it. */
export interface Candidate {
  types: readonly string[];
  affordable: boolean;
  facts: MonFacts | undefined;
}

/** Why a Pokémon fits every block: its stats, moves and abilities that were asked for. Null if it doesn't. */
export function fits(mon: Candidate, filters: readonly Filter[]): string[] | null {
  const reasons = filters.map((filter) => fitsOne(mon, filter));
  if (reasons.includes(null)) return null;
  return [...new Set(reasons.flatMap((why) => why ?? []))];
}

function fitsOne({ types, affordable, facts }: Candidate, filter: Filter): string[] | null {
  switch (filter.kind) {
    case "affordable":
      return affordable ? [] : null;
    case "types":
      return enough(filter, (type) =>
        type === ONE_TYPE ? types.length === 1 : types.includes(type),
      )
        ? []
        : null;
    case "moves":
      return enough(filter, (kind) => facts?.has[kind] !== undefined)
        ? filter.chosen.flatMap((kind) => facts?.has[kind] ?? [])
        : null;
    case "abilities":
      return enough(filter, (ability) => facts?.abilities.includes(ability) ?? false)
        ? filter.chosen.filter((ability) => facts?.abilities.includes(ability))
        : null;
    case "stats": {
      const asked = filter.rules.filter(({ value }) => value !== null);
      if (!asked.every((rule) => facts && follows(facts.baseStats[rule.stat], rule))) return null;
      return STATS.filter(({ id }) => asked.some(({ stat }) => stat === id)).map(
        ({ id, label }) => `${facts?.baseStats[id]} ${label}`,
      );
    }
  }
}

function follows(stat: number, { comparison, value }: StatRule): boolean {
  if (value === null) return true;
  switch (comparison) {
    case "greater than":
      return stat > value;
    case "at least":
      return stat >= value;
    case "at most":
      return stat <= value;
    case "less than":
      return stat < value;
  }
}

const enough = ({ chosen, every }: Choice, has: (choice: string) => boolean) =>
  chosen.length === 0 || (every ? chosen.every(has) : chosen.some(has));
