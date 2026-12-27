import type { FormatSpecies, GameFormat } from "@/lib/format";
import { dependableAttacks, type AttackMove } from "@/lib/prep/attacks";
import {
  HAZARDS,
  JOBS,
  REMOVAL,
  STATUS,
  supportRows,
  type Tool,
  type ToolGroup,
} from "@/lib/prep/support-moves";

/** Moves and abilities for one job: the ones only one of two Pokémon gets, and the ones both do. */
export type KeyMoves = { title: string; first: string[]; second: string[]; both: string[] };

const RECOVERY: readonly Tool[] = [
  { moves: ["Recover", "Roost", "Slack Off", "Soft-Boiled", "Milk Drink", "Shore Up"] },
  { moves: ["Synthesis", "Moonlight", "Morning Sun", "Strength Sap"] },
];

const job = (title: string): ToolGroup => {
  const group = JOBS.find((g) => g.title === title);
  if (!group) throw new Error(`No job called ${title}`);
  return group;
};

const GROUPS: readonly ToolGroup[] = [
  job("Setup"),
  job("Pivoting"),
  { title: "Entry hazards", tools: HAZARDS },
  { title: "Hazard removal", tools: REMOVAL },
  { title: "Status", tools: STATUS.flatMap((group) => group.tools) },
  { title: "Recovery", tools: RECOVERY },
  job("Momentum control"),
];

/** Weaker attacks aren't worth a mention. */
const MIN_POWER = 60;

const powerOf = ({ attack: { power, hits } }: AttackMove) => power * hits[0];

/** The attack of each type that hits hardest on average from this Pokémon's own stats. */
function strongestAttacks(species: FormatSpecies, attacks: readonly AttackMove[]): string[] {
  const strength = (move: AttackMove) =>
    powerOf(move) * move.attack.accuracy * species.baseStats[move.attack.attackStat];
  const best = new Map<string, AttackMove>();
  for (const move of attacks) {
    if (powerOf(move) < MIN_POWER) continue;
    const old = best.get(move.attack.type);
    if (!old || strength(move) > strength(old)) best.set(move.attack.type, move);
  }
  return [...best.values()].map((move) => move.name);
}

function split(title: string, first: Set<string>, second: Set<string>, shown: Set<string>) {
  const names = [...shown].toSorted((a, b) => a.localeCompare(b));
  return {
    title,
    first: names.filter((name) => first.has(name) && !second.has(name)),
    second: names.filter((name) => second.has(name) && !first.has(name)),
    both: names.filter((name) => first.has(name) && second.has(name)),
  };
}

/** The key moves two Pokémon get, by job. Jobs that neither can do are left out. */
export async function keyMoves(
  format: GameFormat,
  first: FormatSpecies,
  second: FormatSpecies,
): Promise<KeyMoves[]> {
  const [a, b] = await Promise.all([
    dependableAttacks(format, first),
    dependableAttacks(format, second),
  ]);
  const named = (moves: readonly AttackMove[]) => new Set(moves.map((move) => move.name));
  const attacks = split(
    "Strongest attack of each type",
    named(a),
    named(b),
    new Set([...strongestAttacks(first, a), ...strongestAttacks(second, b)]),
  );
  const jobs = await Promise.all(
    GROUPS.map(async ({ title, tools }) => {
      const rows = await supportRows(format, { you: [first], opponent: [second] }, tools);
      const using = (side: "you" | "opponent") =>
        new Set(rows.flatMap((row) => row[side].flatMap((holder) => holder.using)));
      const [mine, theirs] = [using("you"), using("opponent")];
      return split(title, mine, theirs, new Set([...mine, ...theirs]));
    }),
  );
  return [attacks, ...jobs].filter((g) => g.first.length + g.second.length + g.both.length > 0);
}
