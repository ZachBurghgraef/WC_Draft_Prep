import type { FormatSpecies, GameFormat, MoveTrait } from "@/lib/format";

/** One row of the support moves: some moves or abilities that do the same job. */
export type Tool = {
  /** Shown name. By default, the moves' own names. */
  label?: string;
  /** A few words on the job it does. */
  tag?: string;
  moves?: readonly string[];
  /** Moves that also count but aren't in the shown name. */
  also?: readonly string[];
  /** Every move of a kind counts. */
  trait?: MoveTrait;
  abilities?: readonly string[];
  /** Pokémon of this type that stand on the ground count. */
  grounded?: string;
  /** What it does, for rows that aren't a few named moves. */
  about?: string;
};

export type ToolGroup = { title: string; tools: readonly Tool[] };

export const HAZARDS: readonly Tool[] = [
  { moves: ["Stealth Rock"] },
  { moves: ["Spikes"] },
  { moves: ["Toxic Spikes"] },
  { moves: ["Sticky Web"] },
  { moves: ["Stone Axe"] },
  { moves: ["Ceaseless Edge"] },
];

export const REMOVAL: readonly Tool[] = [
  { moves: ["Rapid Spin"] },
  { moves: ["Defog"] },
  {
    label: "Other removal",
    tag: "Mortal Spin · Tidy Up · Court Change",
    moves: ["Mortal Spin", "Tidy Up", "Court Change"],
  },
  {
    tag: "Prevention",
    abilities: ["Magic Bounce"],
    about: "An ability that sends hazard and status moves back at whoever used them.",
  },
  {
    label: "Grounded Poison",
    tag: "Toxic Spikes",
    grounded: "Poison",
    about: "A Poison type that touches the ground removes Toxic Spikes when it switches in.",
  },
];

export const STATUS: readonly ToolGroup[] = [
  {
    title: "Burn",
    tools: [
      { moves: ["Will-O-Wisp"] },
      { moves: ["Scald", "Steam Eruption"] },
      { moves: ["Scorching Sands"] },
      { moves: ["Inferno"] },
    ],
  },
  {
    title: "Sleep",
    tools: [
      { moves: ["Spore"] },
      { moves: ["Sleep Powder"] },
      { moves: ["Hypnosis"] },
      { moves: ["Sing"] },
      { moves: ["Yawn", "Dark Void"] },
    ],
  },
  {
    title: "Paralysis",
    tools: [{ moves: ["Thunder Wave"] }, { moves: ["Glare"] }, { moves: ["Stun Spore"] }],
  },
  { title: "Poison / Toxic", tools: [{ moves: ["Toxic"] }, { moves: ["Poison Powder"] }] },
];

const TRICK: Tool = { tag: "Swap items", moves: ["Trick", "Switcheroo"] };

export const JOBS: readonly ToolGroup[] = [
  {
    title: "Pivoting",
    tools: [
      { tag: "Attack", moves: ["U-turn"] },
      { tag: "Attack", moves: ["Volt Switch"] },
      { tag: "Attack", moves: ["Flip Turn"] },
      { tag: "Status", moves: ["Parting Shot"] },
      { tag: "Slow pivot", moves: ["Teleport", "Chilly Reception"] },
      { tag: "Pass boosts", moves: ["Baton Pass"] },
      { tag: "Pass a Substitute", moves: ["Shed Tail"] },
      {
        label: "Pseudo pivots",
        tag: "Faint for a free switch",
        moves: [
          "Explosion",
          "Self-Destruct",
          "Misty Explosion",
          "Final Gambit",
          "Memento",
          "Healing Wish",
          "Lunar Dance",
        ],
        about: "Moves that make the user faint, so a teammate comes in without taking a hit.",
      },
    ],
  },
  {
    title: "Setup",
    tools: [
      { tag: "+2 boosts", moves: ["Swords Dance", "Nasty Plot"], also: ["Tail Glow"] },
      {
        tag: "Attack and Speed",
        moves: ["Dragon Dance", "Quiver Dance"],
        also: ["Shift Gear", "Victory Dance"],
      },
      {
        tag: "Attack and bulk",
        moves: ["Bulk Up", "Calm Mind", "Curse"],
        also: ["Coil", "Take Heart"],
      },
      {
        tag: "All-in boosts",
        moves: ["Shell Smash", "Belly Drum"],
        also: ["Clangorous Soul", "Fillet Away", "No Retreat"],
      },
      { tag: "Speed", moves: ["Agility", "Rock Polish"] },
      {
        tag: "Bulk",
        moves: ["Iron Defense", "Amnesia"],
        also: ["Acid Armor", "Cosmic Power", "Cotton Guard", "Stockpile"],
      },
      {
        label: "Boosting attacks",
        tag: "Boost while attacking",
        trait: "boosting",
        // They boost while charging, which Showdown keeps as code instead of data.
        moves: ["Electro Shot", "Meteor Beam"],
        about: "Attacks that raise the user's own stats at least half the time.",
      },
      {
        label: "Speed Boost / Moxie",
        tag: "Abilities",
        abilities: [
          "Speed Boost",
          "Moxie",
          "Chilling Neigh",
          "Grim Neigh",
          "As One (Glastrier)",
          "As One (Spectrier)",
          "Soul-Heart",
        ],
        about: "Abilities that keep raising the user's stats, each turn or with each knockout.",
      },
    ],
  },
  {
    title: "Momentum control",
    tools: [
      {
        label: "Priority attacks",
        tag: "Move first",
        trait: "priority",
        about: "Attacks that go before normal moves, whatever the Speeds are.",
      },
      { tag: "Remove items", moves: ["Knock Off"] },
      TRICK,
      { tag: "Block shared moves", moves: ["Imprison"] },
      { tag: "Reset boosts", moves: ["Haze"] },
      { tag: "Reset boosts", moves: ["Clear Smog"] },
      {
        label: "Phazing moves",
        tag: "Force a switch",
        moves: ["Roar", "Whirlwind", "Dragon Tail", "Circle Throw"],
      },
      { tag: "Prevent setup", moves: ["Taunt"] },
      { tag: "Lock a move", moves: ["Encore"] },
    ],
  },
  {
    title: "Screens and damage reduction",
    tools: [
      { tag: "Physical screen", moves: ["Reflect"] },
      { tag: "Special screen", moves: ["Light Screen"] },
      { tag: "Both, in snow", moves: ["Aurora Veil"] },
      {
        label: "Damage reduction attacks",
        tag: "Always lower Atk or SpA",
        trait: "weakening",
        about: "Attacks that always lower the target's Attack or Special Attack.",
      },
    ],
  },
  {
    title: "Trapping",
    tools: [
      {
        label: "Ability trapping",
        tag: "Shadow Tag · Arena Trap · Magnet Pull",
        abilities: ["Shadow Tag", "Arena Trap", "Magnet Pull"],
        about:
          "Abilities that stop the opponent from switching. Arena Trap only holds grounded Pokémon, and Magnet Pull only Steel types.",
      },
      { tag: "No switching", moves: ["Mean Look", "Block"] },
      {
        label: "Signature trapping attacks",
        tag: "Such as Magma Storm and Jaw Lock",
        moves: ["Magma Storm", "Jaw Lock", "Thunder Cage", "Spirit Shackle"],
      },
      {
        label: "Common trapping attacks",
        tag: "Such as Whirlpool and Infestation",
        moves: ["Whirlpool", "Infestation", "Fire Spin", "Sand Tomb", "Bind", "Wrap"],
      },
    ],
  },
  {
    title: "Healing",
    tools: [
      { tag: "Team healing", moves: ["Wish"] },
      {
        label: "Partner healing",
        tag: "Heal an ally directly",
        moves: ["Heal Pulse", "Life Dew", "Pollen Puff", "Floral Healing", "Jungle Healing"],
        also: ["Lunar Blessing"],
      },
      { tag: "Cure the team's status", moves: ["Heal Bell"] },
      { tag: "Faint to heal", moves: ["Healing Wish"], also: ["Lunar Dance"] },
    ],
  },
  {
    title: "Speed control",
    tools: [
      { tag: "Slowest moves first", moves: ["Trick Room"] },
      {
        label: "Electroweb / Icy Wind / Bulldoze etc.",
        tag: "Speed drops",
        trait: "slowing",
        about: "Moves that always lower the target's Speed.",
      },
      { tag: "Team Speed", moves: ["Tailwind"] },
      { tag: "Change who's next", moves: ["Quash", "After You"] },
    ],
  },
  {
    title: "Major support moves",
    tools: [
      { tag: "Healing", moves: ["Revival Blessing"] },
      {
        label: "Ally boosting",
        tag: "Doubles",
        moves: ["Coaching", "Dragon Cheer", "Howl", "Decorate", "Aromatic Mist"],
      },
      {
        label: "Ability control",
        tag: "Doubles",
        moves: ["Skill Swap", "Worry Seed", "Gastro Acid", "Simple Beam", "Entrainment", "Doodle"],
      },
      { tag: "Positioning", moves: ["Ally Switch"] },
      TRICK,
      { tag: "Doubles", moves: ["Helping Hand"] },
      { tag: "Doubles", moves: ["Wide Guard", "Quick Guard"] },
      { tag: "Doubles", moves: ["Follow Me", "Rage Powder"] },
      {
        label: "Manual weather",
        tag: "Field control",
        moves: ["Sunny Day", "Rain Dance", "Sandstorm", "Snowscape"],
      },
      {
        label: "Manual terrain",
        tag: "Field control",
        moves: ["Electric Terrain", "Grassy Terrain", "Misty Terrain", "Psychic Terrain"],
      },
      { tag: "Field control", moves: ["Gravity"] },
    ],
  },
];

/** A Pokémon that can do a row's job, and what it does it with. */
export type Holder = { name: string; sprite: string; using: string[] };

export type ToolRow = {
  label: string;
  tag?: string;
  about: string;
  /** In Roster order. */
  you: Holder[];
  opponent: Holder[];
};

type Rosters = Record<"you" | "opponent", readonly FormatSpecies[]>;

/** Which Pokémon on each Roster can do each row's job in this format. */
export function supportRows(
  format: GameFormat,
  rosters: Rosters,
  tools: readonly Tool[],
): Promise<ToolRow[]> {
  return Promise.all(
    tools.map(async (tool) => {
      const { trait } = tool;
      const names = [...(tool.moves ?? []), ...(tool.also ?? [])];
      const moves = [
        ...names.flatMap((name) => format.move(name) ?? []),
        ...(trait ? format.moves().filter((move) => move.traits.includes(trait)) : []),
      ];
      const holders = async (roster: readonly FormatSpecies[]) => {
        const all = await Promise.all(
          roster.map(async (species) => {
            const learns = await Promise.all(
              moves.map((move) => format.learns(species.name, move.name)),
            );
            const using = [
              ...moves.filter((_, i) => learns[i]).map((move) => move.name),
              ...species.abilities.filter((ability) => tool.abilities?.includes(ability)),
            ];
            if (tool.grounded && isGrounded(species, tool.grounded)) {
              using.push(`${tool.grounded} type on the ground`);
            }
            return { name: species.name, sprite: species.sprite, using };
          }),
        );
        return all.filter((holder) => holder.using.length > 0);
      };
      return {
        label: tool.label ?? (tool.moves ?? tool.abilities ?? []).join(" / "),
        tag: tool.tag,
        about: tool.about ?? moves.map((m) => `${m.name}: ${m.description}`).join("\n"),
        you: await holders(rosters.you),
        opponent: await holders(rosters.opponent),
      };
    }),
  );
}

/** Whether a species has the type and can stand on the ground. */
function isGrounded({ types, abilities }: FormatSpecies, type: string) {
  const alwaysLevitates = abilities.join() === "Levitate";
  return types.includes(type) && !types.includes("Flying") && !alwaysLevitates;
}
