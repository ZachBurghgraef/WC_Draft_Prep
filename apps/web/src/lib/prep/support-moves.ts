import type { FormatMove, GameFormat } from "@/lib/format";

/** The support moves on the prep sheet, by job. Doubles moves stay for when doubles is added. */
export const SUPPORT_MOVES = {
  Hazards: ["Stealth Rock", "Spikes", "Toxic Spikes", "Sticky Web", "Ceaseless Edge", "Stone Axe"],
  "Hazard removal": ["Rapid Spin", "Defog", "Mortal Spin", "Tidy Up", "Court Change"],
  Status: [
    "Will-O-Wisp",
    "Thunder Wave",
    "Toxic",
    "Spore",
    "Sleep Powder",
    "Yawn",
    "Stun Spore",
    "Glare",
    "Nuzzle",
  ],
  Pivoting: [
    "U-turn",
    "Volt Switch",
    "Flip Turn",
    "Parting Shot",
    "Teleport",
    "Chilly Reception",
    "Baton Pass",
  ],
  Setup: [
    "Swords Dance",
    "Dragon Dance",
    "Nasty Plot",
    "Calm Mind",
    "Bulk Up",
    "Quiver Dance",
    "Shell Smash",
    "Iron Defense",
    "Curse",
    "Agility",
    "Rock Polish",
  ],
  "Stopping setup": ["Haze", "Clear Smog", "Taunt", "Encore", "Whirlwind", "Roar", "Dragon Tail"],
  Screens: ["Reflect", "Light Screen", "Aurora Veil"],
  Trapping: [
    "Mean Look",
    "Block",
    "Whirlpool",
    "Infestation",
    "Magma Storm",
    "Fire Spin",
    "Sand Tomb",
  ],
  Healing: [
    "Recover",
    "Roost",
    "Slack Off",
    "Soft-Boiled",
    "Synthesis",
    "Moonlight",
    "Morning Sun",
    "Strength Sap",
    "Wish",
    "Healing Wish",
    "Heal Bell",
    "Pain Split",
    "Rest",
  ],
  "Speed control": ["Tailwind", "Trick Room", "Icy Wind", "Electroweb", "Rock Tomb", "Bulldoze"],
  Doubles: [
    "Fake Out",
    "Follow Me",
    "Rage Powder",
    "Helping Hand",
    "Wide Guard",
    "Quick Guard",
    "Ally Switch",
    "Coaching",
  ],
} as const;

export type SupportRow = FormatMove & {
  /** Names of the Pokémon that can learn it, in Roster order. */
  you: string[];
  opponent: string[];
};

export type SupportGroup = {
  job: string;
  /** Moves that somebody on either Roster can learn. */
  moves: SupportRow[];
  /** Names of the rest. */
  unlearned: string[];
};

/** Which Pokémon on each Roster can learn each support move. */
export async function supportMoveGrid(
  format: GameFormat,
  rosters: { you: readonly string[]; opponent: readonly string[] },
): Promise<SupportGroup[]> {
  const learners = async (roster: readonly string[], move: string) => {
    const learns = await Promise.all(roster.map((name) => format.learns(name, move)));
    return roster.filter((_, i) => learns[i]);
  };
  return Promise.all(
    Object.entries(SUPPORT_MOVES).map(async ([job, names]) => {
      const rows = await Promise.all(
        names
          .flatMap((name) => format.move(name) ?? [])
          .map(async (move) => ({
            ...move,
            you: await learners(rosters.you, move.name),
            opponent: await learners(rosters.opponent, move.name),
          })),
      );
      const learned = (row: SupportRow) => row.you.length + row.opponent.length > 0;
      return {
        job,
        moves: rows.filter(learned),
        unlearned: rows.filter((row) => !learned(row)).map((row) => row.name),
      };
    }),
  );
}
