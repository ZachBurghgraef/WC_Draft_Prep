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
import type { MonFacts, SearchFacts } from "./mon-search";

const job = (title: string): ToolGroup => {
  const group = JOBS.find((g) => g.title === title);
  if (!group) throw new Error(`No job called ${title}`);
  return group;
};

/** One kind for all the moves of some rows. */
const anyOf = (label: string, tools: readonly Tool[]): Tool => ({
  label,
  moves: tools.flatMap((tool) => tool.moves ?? []),
});

const REMOVAL_MOVES = REMOVAL.filter((tool) => tool.moves);

/** The kinds of move a Coach can search for: the prep sheet's rows, without those for doubles. */
const GROUPS: readonly ToolGroup[] = [
  { title: "Entry hazards", tools: [anyOf("Any entry hazard", HAZARDS), ...HAZARDS] },
  {
    title: "Hazard removal",
    tools: [anyOf("Any hazard removal", REMOVAL_MOVES), ...REMOVAL_MOVES],
  },
  {
    title: "Pivoting",
    tools: [
      {
        label: "Any pivot move",
        moves: ["U-turn", "Volt Switch", "Flip Turn", "Parting Shot"],
        also: ["Teleport", "Chilly Reception"],
      },
      ...job("Pivoting").tools,
    ],
  },
  job("Setup"),
  {
    title: "Healing",
    tools: [
      {
        label: "Reliable recovery",
        tag: "Such as Recover and Roost",
        moves: ["Recover", "Roost", "Slack Off", "Soft-Boiled", "Milk Drink", "Shore Up"],
        also: ["Synthesis", "Moonlight", "Morning Sun", "Strength Sap"],
      },
      ...job("Healing").tools.filter((tool) => tool.label !== "Partner healing"),
    ],
  },
  { title: "Status", tools: STATUS.map(({ title, tools }) => anyOf(title, tools)) },
  job("Momentum control"),
  job("Speed control"),
  job("Screens and damage reduction"),
  job("Trapping"),
];

/** Weaker attacks aren't worth searching for. */
const MIN_POWER = 60;

const powerOf = ({ attack: { power, hits } }: AttackMove) => power * hits[0];

/** The attack of each type that hits hardest on average from this Pokémon's own stats. */
async function strongestAttacks(
  format: GameFormat,
  species: FormatSpecies,
  banned: ReadonlySet<string>,
): Promise<Map<string, string>> {
  const { baseStats } = format.battleForm(species);
  const strength = (move: AttackMove) =>
    powerOf(move) * move.attack.accuracy * baseStats[move.attack.attackStat];
  const best = new Map<string, AttackMove>();
  for (const move of await dependableAttacks(format, species)) {
    // Nearly everyone learns Tera Blast, so it would make every Pokémon a Normal attacker.
    if (powerOf(move) < MIN_POWER || banned.has(move.name) || move.name === "Tera Blast") continue;
    const old = best.get(move.attack.type);
    if (!old || strength(move) > strength(old)) best.set(move.attack.type, move);
  }
  return new Map([...best].map(([type, move]) => [type, move.name]));
}

/** The base stats, abilities and kinds of move of every species, leaving out what the League bans. */
export async function searchFacts(
  format: GameFormat,
  species: readonly FormatSpecies[],
  battleBans: readonly string[],
): Promise<SearchFacts> {
  const banned = new Set(battleBans);
  const mons = species.map((s) => {
    const facts: MonFacts = {
      baseStats: format.battleForm(s).baseStats,
      abilities: s.abilities.filter((ability) => !banned.has(ability)),
      has: {},
    };
    return { s, facts };
  });
  const byName = new Map(mons.map(({ s, facts }) => [s.name, facts]));

  const groups = await Promise.all(
    GROUPS.map(async ({ title, tools }) => {
      const rows = await supportRows(format, { you: species, opponent: [] }, tools);
      const kinds = rows.flatMap(({ label, tag, you }) => {
        const holders = you
          .map(({ name, using }) => ({ name, using: using.filter((move) => !banned.has(move)) }))
          .filter(({ using }) => using.length > 0);
        for (const { name, using } of holders) {
          const mon = byName.get(name);
          if (mon) mon.has[label] = using;
        }
        return holders.length > 0 ? [{ id: label, label, tag }] : [];
      });
      return { title, kinds };
    }),
  );

  const attackId = (type: string) => `${type} attack`;
  const attacks = await Promise.all(
    mons.map(async ({ s, facts }) => {
      const best = await strongestAttacks(format, s, banned);
      for (const [type, move] of best) facts.has[attackId(type)] = [move];
      return best;
    }),
  );
  const attackKinds = format
    .types()
    .filter(({ name }) => attacks.some((best) => best.has(name)))
    .map(({ name }) => ({ id: attackId(name), label: name }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return {
    groups: [...groups, { title: "Attacks by type", kinds: attackKinds }].filter(
      ({ kinds }) => kinds.length > 0,
    ),
    mons: Object.fromEntries(mons.map(({ s, facts }) => [s.id, facts])),
  };
}
