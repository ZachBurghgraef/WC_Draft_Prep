import type { Lesson } from "../types";
import {
  BULKY_ATTACKER,
  FAST_PHYSICAL,
  FAST_SPECIAL,
  PHYSICAL_WALL,
  STRONG_PHYSICAL,
  STRONG_SPECIAL,
} from "./spreads";

/** Battle strategy: one lesson per topic, in the order of `.scratch/learn/battle-strategy.md`. */
export const STRATEGY_LESSONS: readonly Lesson[] = [
  {
    id: "switching-defensively",
    group: "strategy",
    title: "Switching defensively",
    summary: "Find the teammate that takes nothing from the move you expect.",
    situation:
      "Your Heatran is facing Great Tusk. Corviknight and Toxapex are on your bench. Heatran is four times weak to Ground, and Great Tusk is faster.",
    question: "What do you do?",
    you: [
      { species: "Heatran", moves: ["Magma Storm", "Flash Cannon"], ...FAST_SPECIAL },
      { species: "Corviknight", moves: ["Brave Bird", "Roost"], ...PHYSICAL_WALL },
      { species: "Toxapex", ability: "Regenerator", moves: ["Recover"], ...PHYSICAL_WALL },
    ],
    foe: [{ species: "Great Tusk", moves: ["Headlong Rush", "Ice Spinner"], ...FAST_PHYSICAL }],
    mistake: "stay",
    options: [
      {
        id: "stay",
        label: "Stay in and attack",
        turns: [
          {
            you: "move flashcannon",
            foe: "move headlongrush",
            note: "Great Tusk moves first. Headlong Rush knocks Heatran out from full health, before you get to attack.",
          },
        ],
        why: "Heatran is four times weak to Ground, and Great Tusk is faster at the same investment.",
        claims: [
          { kind: "faints", species: "Heatran" },
          { kind: "first", species: "Great Tusk" },
        ],
      },
      {
        id: "toxapex",
        label: "Switch to Toxapex",
        turns: [
          {
            you: "switch Toxapex",
            foe: "move headlongrush",
            note: "Toxapex is sturdy, but its Poison type makes it weak to Ground. That took a big bite out of it.",
          },
        ],
        why: "Toughness isn't enough. Toxapex is still weak to the move you know is coming.",
        claims: [],
      },
      {
        id: "corviknight",
        label: "Switch to Corviknight",
        best: true,
        turns: [
          {
            you: "switch Corviknight",
            foe: "move headlongrush",
            note: "Nothing happened. Corviknight is a Flying type, so Ground moves can't touch it.",
          },
          {
            you: "move bravebird",
            foe: "move icespinner",
            note: "Now you're healthy and hitting back, and Heatran is safe on the bench for later.",
          },
        ],
        why: "Flying makes Corviknight immune to Ground, and Fighting moves only hit it neutrally.",
        claims: [
          { kind: "immune", species: "Corviknight" },
          { kind: "survives", species: "Heatran" },
        ],
      },
    ],
    takeaway:
      "The best switch-in takes nothing from the move you expect. Look for an immunity first, then a resist.",
  },
  {
    id: "double-switching",
    group: "strategy",
    title: "Double switching",
    summary: "Switch because you expect them to switch.",
    situation:
      "Your Great Tusk is facing Heatran. Your opponent has brought a healthy Corviknight in on your Ground moves twice already. Rotom-Wash is on your bench.",
    question: "What do you do?",
    you: [
      { species: "Great Tusk", moves: ["Headlong Rush", "Rapid Spin"], ...FAST_PHYSICAL },
      { species: "Rotom-Wash", moves: ["Thunderbolt", "Hydro Pump"], ...STRONG_SPECIAL },
    ],
    foe: [
      { species: "Heatran", moves: ["Magma Storm", "Earth Power"], ...FAST_SPECIAL },
      { species: "Corviknight", moves: ["Brave Bird", "Roost", "Defog"], ...PHYSICAL_WALL },
    ],
    mistake: "attack",
    options: [
      {
        id: "attack",
        label: "Use Headlong Rush",
        turns: [
          {
            you: "move headlongrush",
            foe: "switch Corviknight",
            note: "They did it again. Corviknight is immune to Ground, so your turn did nothing.",
          },
          {
            you: "move headlongrush",
            foe: "move bravebird",
            note: "Now Corviknight attacks for free, and you're the one who has to leave.",
          },
        ],
        why: "It's right if Heatran stays, but they had already shown you the pattern.",
        claims: [{ kind: "immune", species: "Corviknight" }],
      },
      {
        id: "double",
        label: "Switch to Rotom-Wash",
        best: true,
        turns: [
          {
            you: "switch Rotom-Wash",
            foe: "switch Corviknight",
            note: "You both switched, and yours is the better matchup. Corviknight is weak to Electric.",
          },
          {
            you: "move thunderbolt",
            foe: "move bravebird",
            note: "This time their favourite switch-in is the one in trouble.",
          },
        ],
        why: "If Heatran had stayed in, Rotom-Wash would still be fine. It resists Fire and Steel, and Levitate makes it immune to Earth Power.",
        claims: [
          { kind: "damage", move: "Thunderbolt", to: "Corviknight", min: 60, max: 95 },
          { kind: "survives", species: "Rotom-Wash" },
        ],
      },
    ],
    takeaway:
      "Before doubling, ask what happens if you're wrong. The best doubles are fine either way.",
  },
  {
    id: "offensive-coverage",
    group: "strategy",
    title: "Offensive coverage",
    summary: "Pick the extra move that hits what walls your main ones.",
    situation:
      "Your Garchomp has Earthquake and Dragon Claw, which get a 1.5 times bonus because they match its types. This week's opponent has Corviknight, Rillaboom and Clefable.",
    question: "Which third attack helps most?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw", "Fire Fang", "Crunch"],
        ...STRONG_PHYSICAL,
      },
    ],
    foe: [
      { species: "Corviknight", moves: ["Iron Defense", "Brave Bird"], ...PHYSICAL_WALL },
      { species: "Rillaboom", moves: ["Drum Beating"], ...STRONG_PHYSICAL },
      { species: "Clefable", moves: ["Moonblast"], ...PHYSICAL_WALL },
    ],
    mistake: "crunch",
    options: [
      {
        id: "crunch",
        label: "Crunch",
        turns: [
          {
            you: "move crunch",
            foe: "move bravebird",
            note: "Crunch hits Corviknight, but only for normal damage.",
          },
          {
            you: "move crunch",
            foe: "switch Clefable",
            note: "Clefable comes in and resists it. They can keep doing this all day.",
          },
        ],
        why: "Crunch is neutral at best here, and Clefable resists it.",
        claims: [],
      },
      {
        id: "stone-edge",
        label: "Stone Edge",
        lead: { moves: ["Earthquake", "Dragon Claw", "Stone Edge"] },
        turns: [
          {
            you: "move stoneedge",
            foe: "move bravebird",
            note: "It's strong, but Corviknight's Steel type cancels out its Flying weakness to Rock.",
          },
          {
            you: "move stoneedge",
            foe: "switch Rillaboom",
            note: "Rillaboom takes normal damage too. Nothing on their team fears this move.",
          },
        ],
        why: "Stone Edge is a good move, just not against this team. It only hits all three neutrally.",
        claims: [],
      },
      {
        id: "fire-fang",
        label: "Fire Fang",
        best: true,
        turns: [
          {
            you: "move firefang",
            foe: "move bravebird",
            note: "Super effective. Corviknight was immune to Earthquake and resisted Dragon Claw, so until now you couldn't touch it.",
          },
          {
            you: "move firefang",
            foe: "switch Rillaboom",
            note: "Rillaboom is weak to it as well. Now there's no comfortable switch into Garchomp.",
          },
        ],
        why: "Fire Fang hits Corviknight and Rillaboom for double damage.",
        claims: [],
      },
    ],
    takeaway:
      "Good coverage is about their Roster. Ask which of their Pokémon can sit in front of you all day.",
  },
  {
    id: "speed-tiers",
    group: "strategy",
    title: "Speed tiers",
    summary: "Base Speed isn't the whole story.",
    situation:
      "Your Garchomp is facing Zapdos, and both are worn down, so whoever moves first wins. Each bar shows how fast that Pokémon can be. You know where your Garchomp sits on its bar, but not where Zapdos does.",
    question: "Do you move first?",
    speedChart: true,
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Stone Edge", "Earthquake"],
        health: 35,
        ...STRONG_PHYSICAL,
      },
      { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
    ],
    foe: [{ species: "Zapdos", moves: ["Hurricane", "Volt Switch"], health: 75, ...FAST_SPECIAL }],
    mistake: "always",
    options: [
      {
        id: "always",
        label: "Yes, Garchomp has the higher base Speed",
        turns: [
          {
            you: "move stoneedge",
            foe: "move hurricane",
            note: "Zapdos moved first. This one went all in on Speed, so it sits at the far right of its bar, past your Garchomp.",
          },
        ],
        why: "Garchomp's bar only starts a little further right. The two bars overlap, so what matters is where each Pokémon sits on its own bar. EVs and nature decide that.",
        claims: [
          { kind: "first", species: "Zapdos" },
          { kind: "faints", species: "Garchomp" },
        ],
      },
      {
        id: "never",
        label: "No, Zapdos is always faster",
        foe: [
          {
            species: "Zapdos",
            moves: ["Hurricane", "Volt Switch"],
            health: 75,
            ...STRONG_SPECIAL,
          },
        ],
        turns: [
          {
            you: "switch Corviknight",
            foe: "move hurricane",
            note: "You ran from a race you would have won. This Zapdos has no Speed nature, so it sits just to the left of your Garchomp.",
          },
        ],
        why: "Most of Zapdos's bar is to the left of your Garchomp. Many Zapdos give up some Speed for more power or bulk, and you move before all of those.",
        claims: [],
      },
      {
        id: "depends",
        label: "Yes, unless Zapdos went all in on Speed",
        best: true,
        foe: [
          {
            species: "Zapdos",
            moves: ["Hurricane", "Volt Switch"],
            health: 75,
            ...STRONG_SPECIAL,
          },
        ],
        turns: [
          {
            you: "move stoneedge",
            foe: "move hurricane",
            note: "This Zapdos has no Speed nature, so it sits just to the left of your Garchomp. Stone Edge finishes it before it can move.",
          },
        ],
        why: "Only the right end of Zapdos's bar is past your Garchomp. The green bars show the same Pokémon with a +1 boost or a Choice Scarf. If Zapdos holds a Scarf, even its slowest version moves first.",
        claims: [
          { kind: "first", species: "Garchomp" },
          { kind: "faints", species: "Zapdos" },
        ],
      },
    ],
    takeaway:
      "Compare the bars, not just base Speed. Where they overlap, EVs and nature decide who moves first.",
  },
  {
    id: "entry-hazards",
    group: "strategy",
    title: "Entry hazards",
    summary: "Set them on the turn they switch.",
    situation:
      "Your Garchomp is facing Toxapex, which is weak to your Earthquake. Their team also has Corviknight, Volcarona and Dragonite, and you expect a switch to Corviknight.",
    question: "What do you do?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw", "Stealth Rock", "Swords Dance"],
        ...FAST_PHYSICAL,
      },
    ],
    foe: [
      { species: "Toxapex", ability: "Regenerator", moves: ["Recover"], ...PHYSICAL_WALL },
      { species: "Corviknight", moves: ["Roost", "Brave Bird"], ...PHYSICAL_WALL },
      { species: "Volcarona", moves: ["Quiver Dance"], ...FAST_SPECIAL },
      { species: "Dragonite", ability: "Multiscale", moves: ["Roost"], ...FAST_PHYSICAL },
    ],
    mistake: "earthquake",
    options: [
      {
        id: "earthquake",
        label: "Earthquake",
        turns: [
          {
            you: "move earthquake",
            foe: "switch Corviknight",
            note: "You called the switch, but Corviknight is immune to Ground. The turn is wasted.",
          },
          {
            you: "move dragonclaw",
            foe: "switch Volcarona",
            note: "Volcarona comes in and only takes the one hit. Nothing is wearing their team down.",
          },
        ],
        why: "If you're right about the switch, Earthquake does nothing.",
        claims: [{ kind: "immune", species: "Corviknight" }],
      },
      {
        id: "swords-dance",
        label: "Swords Dance",
        turns: [
          {
            you: "move swordsdance",
            foe: "switch Corviknight",
            note: "Your Attack doubled, but in front of a Pokémon that is immune to your main attack.",
          },
          {
            you: "move earthquake",
            foe: "move roost",
            note: "Even boosted, Earthquake does nothing to it.",
          },
        ],
        why: "It's tempting, but you'd be boosting in front of the one Pokémon that doesn't mind.",
        claims: [{ kind: "immune", species: "Corviknight" }],
      },
      {
        id: "stealth-rock",
        label: "Stealth Rock",
        best: true,
        turns: [
          {
            you: "move stealthrock",
            foe: "switch Corviknight",
            note: "They switched, and you got the rocks up for free.",
          },
          {
            you: "move dragonclaw",
            foe: "switch Volcarona",
            note: "Volcarona loses half its health just for coming in, and your attack finishes it.",
          },
        ],
        why: "Stealth Rock works whoever comes in, and it keeps working every time they switch.",
        claims: [],
      },
    ],
    takeaway:
      "The best time to set hazards is when they're about to switch. You get them for free.",
  },
  {
    id: "sacrificing",
    group: "strategy",
    title: "Sacrificing a Pokémon",
    summary: "Let one go so another gets in safely.",
    situation:
      "Your Toxapex is at 6% health, facing a healthy Iron Valiant that uses Moonblast. Your Choice Band Scizor is at 25%. Its Bullet Punch moves first and knocks out Iron Valiant.",
    question: "How do you get Scizor in?",
    you: [
      {
        species: "Toxapex",
        ability: "Regenerator",
        moves: ["Toxic"],
        health: 6,
        ...PHYSICAL_WALL,
      },
      {
        species: "Scizor",
        ability: "Technician",
        moves: ["Bullet Punch", "U-turn"],
        item: "Choice Band",
        health: 25,
        ...BULKY_ATTACKER,
      },
    ],
    foe: [{ species: "Iron Valiant", moves: ["Moonblast", "Close Combat"], ...FAST_SPECIAL }],
    mistake: "switch",
    options: [
      {
        id: "switch",
        label: "Switch to Scizor now",
        turns: [
          {
            you: "switch Scizor",
            foe: "move moonblast",
            note: "Scizor took Moonblast on the way in and fainted before it could attack. That was your winner.",
          },
        ],
        why: "Moonblast does 26 to 31% to Scizor, and it only had 25% left.",
        claims: [
          { kind: "faints", species: "Scizor" },
          { kind: "damage", move: "Moonblast", to: "Scizor", min: 25, max: 32 },
        ],
      },
      {
        id: "sacrifice",
        label: "Leave Toxapex in to faint",
        best: true,
        turns: [
          {
            you: "move toxic",
            foe: "move moonblast",
            note: "Toxapex faints. It was nearly gone anyway, and now you choose who comes in for free.",
          },
          {
            you: "switch Scizor",
            note: "Scizor is in without taking a hit.",
          },
          {
            you: "move bulletpunch",
            foe: "move moonblast",
            note: "Bullet Punch goes first and knocks out Iron Valiant.",
          },
        ],
        why: "When a Pokémon faints, the next one comes in without taking a hit.",
        claims: [
          { kind: "faints", species: "Toxapex" },
          { kind: "faints", species: "Iron Valiant" },
          { kind: "survives", species: "Scizor" },
        ],
      },
    ],
    takeaway:
      "A Pokémon that's nearly gone can still buy a safe entry for the one that wins the game.",
  },
  {
    id: "set-up-moves",
    group: "strategy",
    title: "Set-up moves",
    summary: "Boost when they can't punish you.",
    situation:
      "Your Garchomp knows Swords Dance. It's facing a Zapdos whose Choice Specs lock it into Thunderbolt.",
    question: "What do you do?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Swords Dance"],
        ...FAST_PHYSICAL,
      },
    ],
    foe: [
      { species: "Zapdos", moves: ["Thunderbolt"], item: "Choice Specs", ...FAST_SPECIAL },
      { species: "Clefable", ability: "Magic Guard", moves: ["Moonblast"], ...PHYSICAL_WALL },
    ],
    mistake: "earthquake",
    options: [
      {
        id: "earthquake",
        label: "Earthquake",
        turns: [
          {
            you: "move earthquake",
            foe: "move thunderbolt",
            note: "Neither move did anything. Zapdos is part Flying, and Garchomp is part Ground.",
          },
          {
            you: "move earthquake",
            foe: "switch Clefable",
            note: "Clefable comes in and takes an ordinary Earthquake. It can live with that.",
          },
        ],
        why: "Zapdos is immune to it, so you gave away a free turn.",
        claims: [
          { kind: "immune", species: "Zapdos" },
          { kind: "survives", species: "Clefable" },
          { kind: "damage", move: "Earthquake", to: "Clefable", min: 30, max: 50 },
        ],
      },
      {
        id: "swords-dance",
        label: "Swords Dance",
        best: true,
        turns: [
          {
            you: "move swordsdance",
            foe: "move thunderbolt",
            note: "Thunderbolt can't touch a Ground type, so you doubled your Attack for free.",
          },
          {
            you: "move earthquake",
            foe: "switch Clefable",
            note: "The same switch now costs them twice as much.",
          },
        ],
        why: "Garchomp is immune to Electric, so Zapdos can't hurt it without switching out first.",
        claims: [{ kind: "damage", move: "Earthquake", to: "Clefable", min: 60, max: 95 }],
      },
    ],
    takeaway:
      "Set up when they can't punish you: when they're locked into a weak move, or have to switch.",
  },
  {
    id: "win-conditions",
    group: "strategy",
    title: "Win conditions",
    summary: "Clear the path for the Pokémon that finishes the game.",
    situation:
      "Your opponent has three left: Corviknight at 40%, and Heatran and Gholdengo at half health. Your healthy Garchomp is faster than the last two, and its Earthquake knocks out both. It's facing Corviknight now, with a healthy Rotom-Wash on your bench.",
    question: "What do you do?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw", "Swords Dance"],
        ...FAST_PHYSICAL,
      },
      { species: "Rotom-Wash", moves: ["Thunderbolt", "Hydro Pump"], ...STRONG_SPECIAL },
    ],
    foe: [
      { species: "Corviknight", moves: ["Body Press", "Roost"], health: 40, ...PHYSICAL_WALL },
      { species: "Heatran", moves: ["Magma Storm", "Flash Cannon"], health: 50, ...STRONG_SPECIAL },
      { species: "Gholdengo", moves: ["Make It Rain"], health: 50, ...STRONG_SPECIAL },
    ],
    mistake: "dragon-claw",
    options: [
      {
        id: "dragon-claw",
        label: "Dragon Claw",
        turns: [
          {
            you: "move dragonclaw",
            foe: "move bodypress",
            note: "Corviknight resists it and hits you back.",
          },
          {
            you: "move dragonclaw",
            foe: "move roost",
            note: "Then it heals. The only one getting weaker is Garchomp, the Pokémon that can win this game.",
          },
        ],
        why: "You're putting your winner at risk for little damage.",
        claims: [],
      },
      {
        id: "swords-dance",
        label: "Swords Dance",
        turns: [
          {
            you: "move swordsdance",
            foe: "move bodypress",
            note: "Your Attack doubled, and Garchomp took a hit for it.",
          },
          {
            you: "move earthquake",
            foe: "move bodypress",
            note: "More power doesn't help Earthquake against a Pokémon that's immune to it.",
          },
        ],
        why: "The problem was never power. Corviknight is immune to Earthquake.",
        claims: [{ kind: "immune", species: "Corviknight" }],
      },
      {
        id: "rotom-wash",
        label: "Switch to Rotom-Wash",
        best: true,
        turns: [
          {
            you: "switch Rotom-Wash",
            foe: "move bodypress",
            note: "Rotom-Wash comes in and takes the hit, so Garchomp doesn't have to.",
          },
          {
            you: "move thunderbolt",
            foe: "move bodypress",
            note: "Thunderbolt knocks out Corviknight. The only thing in Garchomp's way is gone.",
          },
          { foe: "switch Heatran", note: "They send in Heatran. Now bring Garchomp back." },
          {
            you: "switch Garchomp",
            foe: "move flashcannon",
            note: "Garchomp takes a hit on the way in, but it was kept healthy for this moment.",
          },
          {
            you: "move earthquake",
            foe: "move flashcannon",
            note: "One down.",
          },
          { foe: "switch Gholdengo", note: "Only Gholdengo is left, and Garchomp is faster." },
          {
            you: "move earthquake",
            foe: "move makeitrain",
            note: "That's the game, because you removed the obstacle first.",
          },
        ],
        why: "Thunderbolt knocks out Corviknight from 40%, and then nothing stops Garchomp.",
        claims: [
          { kind: "faints", species: "Corviknight" },
          { kind: "faints", species: "Heatran" },
          { kind: "faints", species: "Gholdengo" },
          { kind: "survives", species: "Garchomp" },
        ],
      },
    ],
    takeaway:
      "Find the Pokémon that wins the game, then ask what's in its way. Use the others to remove it.",
  },
  {
    id: "priority-moves",
    group: "strategy",
    title: "Priority moves",
    summary: "Some moves go first, whatever the Speed.",
    situation:
      "Your Dragonite is at 20% health, facing a faster Weavile at 30%. You have Extreme Speed, and Weavile has Ice Shard.",
    question: "What do you do?",
    you: [
      {
        species: "Dragonite",
        ability: "Multiscale",
        moves: ["Extreme Speed", "Dragon Claw"],
        health: 20,
        ...STRONG_PHYSICAL,
      },
      { species: "Garchomp", ability: "Rough Skin", moves: ["Earthquake"], ...FAST_PHYSICAL },
    ],
    foe: [
      { species: "Weavile", moves: ["Ice Shard", "Ice Spinner"], health: 30, ...FAST_PHYSICAL },
    ],
    mistake: "dragon-claw",
    options: [
      {
        id: "dragon-claw",
        label: "Dragon Claw",
        turns: [
          {
            you: "move dragonclaw",
            foe: "move iceshard",
            note: "Weavile moves first, and Dragonite is four times weak to Ice.",
          },
        ],
        why: "Weavile is faster, so a normal move never gets to happen.",
        claims: [
          { kind: "faints", species: "Dragonite" },
          { kind: "first", species: "Weavile" },
        ],
      },
      {
        id: "switch",
        label: "Switch to Garchomp",
        turns: [
          {
            you: "switch Garchomp",
            foe: "move iceshard",
            note: "Something else takes the hit, and Weavile is still standing.",
          },
        ],
        why: "You give up a knockout you already have.",
        claims: [{ kind: "survives", species: "Weavile" }],
      },
      {
        id: "extreme-speed",
        label: "Extreme Speed",
        best: true,
        turns: [
          {
            you: "move extremespeed",
            foe: "move iceshard",
            note: "You go first, even though Weavile is faster and used a priority move too.",
          },
        ],
        why: "Extreme Speed has +2 priority and Ice Shard has +1. The higher priority goes first.",
        claims: [
          { kind: "first", species: "Dragonite" },
          { kind: "faints", species: "Weavile" },
          { kind: "survives", species: "Dragonite" },
        ],
      },
    ],
    takeaway:
      "A faster Pokémon on low health isn't safe from priority. Know which of theirs have it too.",
  },
  {
    id: "terastallizing",
    group: "strategy",
    title: "Terastallizing",
    summary: "Change type when it changes who wins.",
    situation:
      "It's the last Pokémon on each side. Your healthy Gholdengo, a Tera Captain with Tera Flying, is facing a faster Garchomp at 30%. You've seen its four moves: Earthquake, Dragon Claw, Swords Dance and Stealth Rock.",
    question: "What do you do?",
    you: [
      {
        species: "Gholdengo",
        moves: ["Make It Rain", "Nasty Plot"],
        teraType: "Flying",
        ...STRONG_SPECIAL,
      },
    ],
    foe: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw", "Swords Dance", "Stealth Rock"],
        health: 30,
        ...STRONG_PHYSICAL,
      },
    ],
    mistake: "attack",
    options: [
      {
        id: "attack",
        label: "Make It Rain without Terastallizing",
        turns: [
          {
            you: "move makeitrain",
            foe: "move earthquake",
            note: "Your attack would have won, but Garchomp's Earthquake knocks you out first.",
          },
        ],
        why: "You had enough damage. What you didn't have was the turn.",
        claims: [
          { kind: "faints", species: "Gholdengo" },
          { kind: "first", species: "Garchomp" },
        ],
      },
      {
        id: "nasty-plot",
        label: "Nasty Plot",
        turns: [
          {
            you: "move nastyplot",
            foe: "move earthquake",
            note: "You don't need more power, and Earthquake still comes first.",
          },
        ],
        why: "Boosting doesn't help when you faint before you can use it.",
        claims: [{ kind: "faints", species: "Gholdengo" }],
      },
      {
        id: "tera",
        label: "Terastallize and use Make It Rain",
        best: true,
        turns: [
          {
            you: "move makeitrain terastallize",
            foe: "move earthquake",
            note: "As a Flying type, Gholdengo is immune to Earthquake. You survive, attack and win the game.",
          },
        ],
        why: "If Garchomp had guessed it and used Dragon Claw, you'd still survive and win, since that does at most 57%.",
        claims: [
          { kind: "immune", species: "Gholdengo" },
          { kind: "faints", species: "Garchomp" },
        ],
      },
    ],
    takeaway:
      "Terastallize when it changes who wins the exchange. Living through a hit is often worth more than extra damage.",
  },
  {
    id: "status",
    group: "strategy",
    title: "Status",
    summary: "Take away what that Pokémon is good at.",
    situation:
      "Your healthy Rotom-Wash is facing a healthy Garchomp that relies on physical attacks. Burn halves the damage of physical attacks, and paralysis halves Speed.",
    question: "What do you do?",
    you: [
      {
        species: "Rotom-Wash",
        moves: ["Thunder Wave", "Hydro Pump", "Will-O-Wisp"],
        evs: { hp: 252, def: 252 },
        nature: "Bold",
      },
    ],
    foe: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Dragon Claw", "Earthquake"],
        ...FAST_PHYSICAL,
      },
    ],
    mistake: "thunder-wave",
    options: [
      {
        id: "thunder-wave",
        label: "Thunder Wave",
        turns: [
          {
            you: "move thunderwave",
            foe: "move dragonclaw",
            note: "Garchomp is part Ground, so it can't be paralyzed by Thunder Wave. You took a hit for nothing.",
          },
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "Garchomp is still hitting at full strength.",
          },
        ],
        why: "Ground types are immune to Electric moves, including Thunder Wave.",
        claims: [{ kind: "immune", species: "Garchomp" }],
      },
      {
        id: "hydro-pump",
        label: "Hydro Pump",
        turns: [
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "That's decent damage, but Garchomp still hits your whole team at full strength.",
          },
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "You're trading hits evenly with one of their best attackers.",
          },
        ],
        why: "It isn't bad. It just doesn't take away what makes Garchomp dangerous.",
        claims: [],
      },
      {
        id: "will-o-wisp",
        label: "Will-O-Wisp",
        best: true,
        turns: [
          {
            you: "move willowisp",
            foe: "move dragonclaw",
            note: "Garchomp is burned. Watch what the same attack does next turn.",
          },
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "Half the damage, and the burn follows Garchomp for the rest of the battle.",
          },
        ],
        why: "Garchomp lives on physical attacks, and burn halves them. Will-O-Wisp can miss, since it's 85% accurate.",
        claims: [],
      },
    ],
    takeaway: "Pick the status that takes away what that Pokémon is good at.",
  },
  {
    id: "reading-their-team",
    group: "strategy",
    title: "Reading their team",
    summary: "Spot the plan before turn one.",
    situation:
      "They've brought Pelipper, Barraskewda, Kingdra, Corviknight, Great Tusk and Clefable. Your fastest Pokémon is a Choice Scarf Garchomp. A few turns in, Pelipper has made it rain and Barraskewda is in.",
    question: "What should you have planned for?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw"],
        item: "Choice Scarf",
        ...FAST_PHYSICAL,
      },
    ],
    foe: [
      {
        species: "Barraskewda",
        ability: "Swift Swim",
        moves: ["Liquidation", "Ice Fang"],
        item: "Life Orb",
        ...STRONG_PHYSICAL,
      },
      { species: "Pelipper", ability: "Drizzle", moves: ["Roost"], item: "Damp Rock" },
      { species: "Kingdra", ability: "Swift Swim", moves: ["Hydro Pump"], ...FAST_SPECIAL },
      { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
      { species: "Great Tusk", moves: ["Headlong Rush"], ...FAST_PHYSICAL },
      { species: "Clefable", moves: ["Moonblast"], ...PHYSICAL_WALL },
    ],
    field: { weather: "raindance" },
    mistake: "nothing",
    options: [
      {
        id: "nothing",
        label: "Nothing special, since Garchomp outruns them all",
        turns: [
          {
            you: "move earthquake",
            foe: "move icefang",
            note: "Barraskewda moved first, even against your Choice Scarf. Swift Swim doubles its Speed in rain.",
          },
        ],
        why: "Garchomp only outruns their team when it isn't raining.",
        claims: [
          { kind: "first", species: "Barraskewda" },
          { kind: "faints", species: "Garchomp" },
        ],
      },
      {
        id: "great-tusk",
        label: "Great Tusk, because it's their strongest Pokémon",
        you: [
          {
            species: "Skarmory",
            ability: "Sturdy",
            moves: ["Brave Bird", "Roost"],
            ...PHYSICAL_WALL,
          },
        ],
        turns: [
          {
            you: "move bravebird",
            foe: "move liquidation",
            note: "Your answer to Great Tusk is in, but it's Barraskewda doing the damage, with rain behind every hit.",
          },
        ],
        why: "Great Tusk matters, but it isn't what ties this team together.",
        claims: [{ kind: "first", species: "Barraskewda" }],
      },
      {
        id: "rain",
        label: "Rain",
        best: true,
        you: [
          {
            species: "Rotom-Wash",
            moves: ["Thunderbolt", "Will-O-Wisp"],
            evs: { hp: 252, spa: 252 },
            nature: "Modest",
          },
        ],
        turns: [
          {
            you: "move thunderbolt",
            foe: "move liquidation",
            note: "You kept Rotom-Wash healthy for this. It resists Water even in rain, and Thunderbolt knocks Barraskewda out.",
          },
        ],
        why: "Pelipper's Drizzle starts the rain, and Swift Swim doubles Speed for Barraskewda and Kingdra. Expect Pelipper to hold Damp Rock, which makes rain last 8 turns instead of 5.",
        claims: [
          { kind: "faints", species: "Barraskewda" },
          { kind: "survives", species: "Rotom-Wash" },
        ],
      },
    ],
    takeaway:
      "Look for Pokémon that only make sense together. They show you the plan, and often the items.",
  },
  {
    id: "sun",
    group: "strategy",
    title: "Sun",
    summary: "Their sun powers up your Fire moves too.",
    situation:
      "Your opponent's Torkoal set the sun, then left. Your Clefable is facing their Corviknight, which is at half health. In sun, Fire moves do 1.5 times damage and Water moves do half.",
    question: "What do you do?",
    you: [
      {
        species: "Clefable",
        ability: "Magic Guard",
        moves: ["Moonblast", "Flamethrower", "Moonlight"],
        evs: { hp: 252, def: 252 },
        nature: "Bold",
      },
    ],
    foe: [
      { species: "Corviknight", moves: ["Iron Head", "Roost"], health: 50, ...PHYSICAL_WALL },
      { species: "Torkoal", ability: "Drought", moves: ["Lava Plume"] },
    ],
    field: { weather: "sunnyday" },
    mistake: "moonblast",
    options: [
      {
        id: "moonblast",
        label: "Moonblast",
        turns: [
          {
            you: "move moonblast",
            foe: "move ironhead",
            note: "Moonblast matches Clefable's type, but Corviknight's Steel type resists it.",
          },
          {
            you: "move moonblast",
            foe: "move roost",
            note: "Then it simply heals the damage back.",
          },
        ],
        why: "A resisted attack isn't enough to finish it, even with Clefable's type bonus.",
        claims: [{ kind: "survives", species: "Corviknight" }],
      },
      {
        id: "moonlight",
        label: "Moonlight",
        turns: [
          {
            you: "move moonlight",
            foe: "move ironhead",
            note: "Moonlight heals two thirds in sun, but Corviknight is still there.",
          },
        ],
        why: "It's a fine move in sun, but you'd be passing up a knockout.",
        claims: [{ kind: "survives", species: "Corviknight" }],
      },
      {
        id: "flamethrower",
        label: "Flamethrower",
        best: true,
        turns: [
          {
            you: "move flamethrower",
            foe: "move ironhead",
            note: "Knocked out. Their own sun gave you the extra damage you needed.",
          },
        ],
        why: "Flamethrower normally does 35 to 42% to a Corviknight with full HP EVs. In sun it does 53 to 63%.",
        claims: [{ kind: "faints", species: "Corviknight" }],
      },
    ],
    takeaway: "The sun is yours too. Check your Fire moves before you wait for it to end.",
  },
  {
    id: "rain",
    group: "strategy",
    title: "Rain",
    summary: "Rain makes your riskiest move your safest.",
    situation:
      "Your opponent's Pelipper made it rain. Your Zapdos is facing their Great Tusk. In rain, Water moves do 1.5 times damage and Fire moves do half.",
    question: "What do you do?",
    you: [{ species: "Zapdos", moves: ["Thunderbolt", "Heat Wave", "Hurricane"], ...FAST_SPECIAL }],
    foe: [
      { species: "Great Tusk", moves: ["Ice Spinner"], ...FAST_PHYSICAL },
      { species: "Pelipper", ability: "Drizzle", moves: ["Roost"] },
    ],
    field: { weather: "raindance" },
    mistake: "thunderbolt",
    options: [
      {
        id: "thunderbolt",
        label: "Thunderbolt",
        turns: [
          {
            you: "move thunderbolt",
            foe: "move icespinner",
            note: "Great Tusk is part Ground, so it's immune, and it hits you back.",
          },
        ],
        why: "Ground types are immune to Electric.",
        claims: [{ kind: "immune", species: "Great Tusk" }],
      },
      {
        id: "heat-wave",
        label: "Heat Wave",
        turns: [
          {
            you: "move heatwave",
            foe: "move icespinner",
            note: "Rain cuts Fire damage in half, so that barely hurt.",
          },
        ],
        why: "In rain, Heat Wave only does about 20 to 25%.",
        claims: [{ kind: "damage", move: "Heat Wave", to: "Great Tusk", min: 19, max: 26 }],
      },
      {
        id: "hurricane",
        label: "Hurricane",
        best: true,
        turns: [
          {
            you: "move hurricane",
            foe: "move icespinner",
            note: "Knocked out. In rain, Hurricane can't miss.",
          },
        ],
        why: "Hurricane is normally only 70% accurate. Rain takes the risk away.",
        claims: [{ kind: "faints", species: "Great Tusk" }],
      },
    ],
    takeaway:
      "Weather changes accuracy as well as damage. Rain turns your riskiest move into your safest.",
  },
  {
    id: "sand",
    group: "strategy",
    title: "Sand",
    summary: "Hit Rock types with physical moves.",
    situation:
      "Your opponent's Tyranitar is healthy and its sand is up. Your last Pokémon just fainted, so you get a free switch. Sand raises the Special Defense of Rock types by half, and wears down everyone but Rock, Ground and Steel types.",
    question: "Who do you send in?",
    you: [{ species: "Great Tusk", moves: ["Close Combat"], ...FAST_PHYSICAL }],
    foe: [
      {
        species: "Tyranitar",
        ability: "Sand Stream",
        moves: ["Stone Edge", "Crunch"],
        ...BULKY_ATTACKER,
      },
    ],
    field: { weather: "sandstorm" },
    mistake: "rotom-wash",
    options: [
      {
        id: "rotom-wash",
        label: "Rotom-Wash",
        you: [{ species: "Rotom-Wash", moves: ["Hydro Pump"], ...FAST_SPECIAL }],
        turns: [
          {
            you: "move hydropump",
            foe: "move crunch",
            note: "Super effective, but Tyranitar is still standing. Sand made it much sturdier against special moves.",
          },
        ],
        why: "Hydro Pump would normally do 76 to 91%. In sand it only does 51 to 61%.",
        claims: [
          { kind: "damage", move: "Hydro Pump", to: "Tyranitar", min: 50, max: 62 },
          { kind: "survives", species: "Tyranitar" },
        ],
      },
      {
        id: "dragonite",
        label: "Dragonite",
        you: [
          {
            species: "Dragonite",
            ability: "Multiscale",
            moves: ["Dragon Claw"],
            ...STRONG_PHYSICAL,
          },
        ],
        turns: [
          {
            you: "move dragonclaw",
            foe: "move stoneedge",
            note: "Dragonite is weak to Rock, and the sand hurts it on top.",
          },
        ],
        why: "Sand damage also breaks Multiscale after one turn, so Dragonite loses its extra bulk.",
        claims: [{ kind: "survives", species: "Tyranitar" }],
      },
      {
        id: "great-tusk",
        label: "Great Tusk",
        best: true,
        turns: [
          {
            you: "move closecombat",
            foe: "move crunch",
            note: "Four times effective, and physical, so the sand doesn't soften it. Tyranitar is gone.",
          },
        ],
        why: "Ground types take no sand damage either, so Great Tusk is healthy for the next fight.",
        claims: [{ kind: "faints", species: "Tyranitar" }],
      },
    ],
    takeaway:
      "In sand, hit Rock types with physical moves and prefer Pokémon that sand doesn't hurt.",
  },
  {
    id: "snow",
    group: "strategy",
    title: "Snow",
    summary: "Hit Ice types with special moves.",
    situation:
      "Your opponent's Ninetales-Alola set snow, then left. Your Iron Valiant, mostly a special attacker, is facing their Kyurem at 75% health. Both of your moves are super effective. Snow raises the Defense of Ice types by half.",
    question: "Which move do you use?",
    you: [
      {
        species: "Iron Valiant",
        moves: ["Moonblast", "Close Combat"],
        evs: { atk: 4, spa: 252, spe: 252 },
        nature: "Naive",
      },
    ],
    foe: [
      { species: "Kyurem", moves: ["Ice Beam", "Earth Power"], health: 75, ...FAST_SPECIAL },
      { species: "Ninetales-Alola", ability: "Snow Warning", moves: ["Moonblast"] },
    ],
    field: { weather: "snowscape" },
    mistake: "close-combat",
    options: [
      {
        id: "close-combat",
        label: "Close Combat",
        turns: [
          {
            you: "move closecombat",
            foe: "move icebeam",
            note: "Kyurem hangs on. Snow raised its Defense, and Close Combat lowered yours before it hit back.",
          },
        ],
        why: "It's normally your stronger move here, at 91 to 107%. In snow it only does 60 to 72%.",
        claims: [
          { kind: "damage", move: "Close Combat", to: "Kyurem", min: 59, max: 73 },
          { kind: "survives", species: "Kyurem" },
        ],
      },
      {
        id: "moonblast",
        label: "Moonblast",
        best: true,
        turns: [
          {
            you: "move moonblast",
            foe: "move icebeam",
            note: "Knocked out. Moonblast is special, so the snow doesn't matter.",
          },
        ],
        why: "Moonblast does 82 to 97%, whatever the weather.",
        claims: [{ kind: "faints", species: "Kyurem" }],
      },
    ],
    takeaway: "In snow, hit Ice types with special moves. It's the reverse of sand.",
  },
  {
    id: "electric-terrain",
    group: "strategy",
    title: "Electric Terrain",
    summary: "The attacker has to be on the ground.",
    situation:
      "Your opponent's Pincurchin set Electric Terrain, then left. Their Corviknight is in at full health, and you get a free switch. The terrain gives Electric moves 1.3 times damage, but only from Pokémon on the ground.",
    question: "Who can knock Corviknight out in one hit?",
    you: [
      { species: "Iron Hands", moves: ["Wild Charge"], ability: "Quark Drive", ...BULKY_ATTACKER },
    ],
    foe: [
      {
        species: "Corviknight",
        moves: ["Brave Bird", "Roost"],
        evs: { hp: 252, spd: 4 },
        nature: "Serious",
      },
      { species: "Pincurchin", ability: "Electric Surge", moves: ["Discharge"] },
    ],
    field: { terrain: "electricterrain" },
    mistake: "zapdos",
    options: [
      {
        id: "zapdos",
        label: "Zapdos",
        you: [{ species: "Zapdos", moves: ["Thunderbolt"], ...FAST_SPECIAL }],
        turns: [
          {
            you: "move thunderbolt",
            foe: "move roost",
            note: "Close, but it survives and heals. Zapdos flies, so the terrain gave it no boost.",
          },
        ],
        why: "A Flying type isn't grounded. Thunderbolt does 83 to 98%.",
        claims: [
          { kind: "damage", move: "Thunderbolt", to: "Corviknight", min: 81, max: 99 },
          { kind: "survives", species: "Corviknight" },
        ],
      },
      {
        id: "rotom-wash",
        label: "Rotom-Wash",
        you: [{ species: "Rotom-Wash", moves: ["Thunderbolt"], ...FAST_SPECIAL }],
        turns: [
          {
            you: "move thunderbolt",
            foe: "move roost",
            note: "No boost here either. Levitate keeps Rotom-Wash off the ground.",
          },
        ],
        why: "Levitate means it isn't grounded. Thunderbolt does 73 to 86%.",
        claims: [
          { kind: "damage", move: "Thunderbolt", to: "Corviknight", min: 72, max: 87 },
          { kind: "survives", species: "Corviknight" },
        ],
      },
      {
        id: "iron-hands",
        label: "Iron Hands",
        best: true,
        turns: [
          {
            you: "move wildcharge",
            foe: "move bravebird",
            note: "Iron Hands stands on the ground, so it gets the boost, and that's the knockout.",
          },
        ],
        why: "Without the terrain, Wild Charge does 82 to 97%. The terrain's boost is enough on its own, and it also sets off Iron Hands' Quark Drive ability, which raises its Attack.",
        claims: [{ kind: "faints", species: "Corviknight" }],
      },
    ],
    takeaway: "Being an Electric type isn't enough. The attacker has to be on the ground.",
  },
  {
    id: "grassy-terrain",
    group: "strategy",
    title: "Grassy Terrain",
    summary: "It weakens Earthquake, not every Ground move.",
    situation:
      "Your opponent's Rillaboom set Grassy Terrain, then left. Your Great Tusk is facing a Heatran at full health.",
    question: "What do you do?",
    you: [{ species: "Great Tusk", moves: ["Earthquake", "Headlong Rush"], ...FAST_PHYSICAL }],
    foe: [
      {
        species: "Heatran",
        moves: ["Magma Storm"],
        evs: { hp: 252, spa: 252 },
        nature: "Modest",
      },
      { species: "Rillaboom", ability: "Grassy Surge", moves: ["Drum Beating"] },
    ],
    field: { terrain: "grassyterrain" },
    mistake: "earthquake",
    options: [
      {
        id: "earthquake",
        label: "Earthquake",
        turns: [
          {
            you: "move earthquake",
            foe: "move magmastorm",
            note: "Heatran survives and burns through you. The terrain cut Earthquake in half, then healed Heatran a little.",
          },
        ],
        why: "It normally knocks Heatran out easily. Here, one with full HP EVs survives at 82 to 97%.",
        claims: [
          { kind: "damage", move: "Earthquake", to: "Heatran", min: 81, max: 98 },
          { kind: "survives", species: "Heatran" },
        ],
      },
      {
        id: "headlong-rush",
        label: "Headlong Rush",
        best: true,
        turns: [
          {
            you: "move headlongrush",
            foe: "move magmastorm",
            note: "Also a Ground move, but at full power. Heatran is out.",
          },
        ],
        why: "The terrain only weakens Earthquake, Bulldoze and Magnitude.",
        claims: [{ kind: "faints", species: "Heatran" }],
      },
    ],
    takeaway:
      "Grassy Terrain weakens certain moves, not the whole Ground type. A second Ground move gets around it.",
  },
  {
    id: "psychic-terrain",
    group: "strategy",
    title: "Psychic Terrain",
    summary: "It takes away your priority moves.",
    situation:
      "Your opponent's Indeedee set Psychic Terrain, then left. Your healthy Dragonite has Multiscale and is facing a faster Iron Valiant at 20%.",
    question: "What do you do?",
    you: [
      {
        species: "Dragonite",
        ability: "Multiscale",
        moves: ["Extreme Speed", "Dragon Claw", "Earthquake"],
        ...STRONG_PHYSICAL,
      },
    ],
    foe: [
      { species: "Iron Valiant", moves: ["Moonblast"], health: 20, ...FAST_SPECIAL },
      { species: "Indeedee", ability: "Psychic Surge", moves: ["Psychic"] },
    ],
    field: { terrain: "psychicterrain" },
    mistake: "extreme-speed",
    options: [
      {
        id: "extreme-speed",
        label: "Extreme Speed",
        turns: [
          {
            you: "move extremespeed",
            foe: "move moonblast",
            note: "Blocked. Psychic Terrain protects Pokémon on the ground from priority moves.",
          },
          {
            you: "move earthquake",
            foe: "move moonblast",
            note: "Multiscale only works at full health, so the second Moonblast knocks you out before you can fix it.",
          },
        ],
        why: "It would normally win on the spot, but not on this terrain.",
        claims: [
          { kind: "survives", species: "Iron Valiant" },
          { kind: "faints", species: "Dragonite" },
        ],
      },
      {
        id: "dragon-claw",
        label: "Dragon Claw",
        turns: [
          {
            you: "move dragonclaw",
            foe: "move moonblast",
            note: "Iron Valiant is part Fairy, so Dragon moves do nothing to it.",
          },
        ],
        why: "Fairy types are immune to Dragon.",
        claims: [{ kind: "immune", species: "Iron Valiant" }],
      },
      {
        id: "earthquake",
        label: "Earthquake",
        best: true,
        turns: [
          {
            you: "move earthquake",
            foe: "move moonblast",
            note: "Iron Valiant moved first, but Multiscale halved the hit. You survive and knock it out.",
          },
        ],
        why: "Through Multiscale, Moonblast only does about half, so you can afford to move second.",
        claims: [
          { kind: "faints", species: "Iron Valiant" },
          { kind: "survives", species: "Dragonite" },
        ],
      },
    ],
    takeaway:
      "Psychic Terrain takes away your safety net. Before relying on priority, check the terrain.",
  },
  {
    id: "misty-terrain",
    group: "strategy",
    title: "Misty Terrain",
    summary: "The right move changes with the field.",
    situation:
      "This is the status lesson again, with one change. Your Rotom-Wash is facing a Garchomp that relies on physical attacks, and their Weezing-Galar has set Misty Terrain.",
    question: "What do you do?",
    you: [
      {
        species: "Rotom-Wash",
        moves: ["Will-O-Wisp", "Hydro Pump", "Volt Switch", "Protect"],
        evs: { hp: 252, def: 252 },
        nature: "Bold",
      },
    ],
    foe: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Dragon Claw", "Earthquake"],
        ...FAST_PHYSICAL,
      },
      { species: "Weezing-Galar", ability: "Misty Surge", moves: ["Strange Steam"] },
    ],
    field: { terrain: "mistyterrain" },
    mistake: "will-o-wisp",
    options: [
      {
        id: "will-o-wisp",
        label: "Will-O-Wisp",
        turns: [
          {
            you: "move willowisp",
            foe: "move dragonclaw",
            note: "It failed. Garchomp is on the ground, so the terrain protects it from being burned.",
          },
        ],
        why: "Pokémon on the ground can't get a status condition in Misty Terrain.",
        claims: [],
      },
      {
        id: "stay",
        label: "Play it safe with Protect, because Dragon Claw is halved",
        turns: [
          {
            you: "move protect",
            foe: "move dragonclaw",
            note: "Protect works this once, but nothing has changed.",
          },
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "Dragon Claw did full damage. The terrain only softens it against Pokémon on the ground, and Rotom-Wash has Levitate.",
          },
        ],
        why: "The halving only protects grounded Pokémon, and yours isn't one.",
        claims: [],
      },
      {
        id: "hydro-pump",
        label: "Hydro Pump",
        best: true,
        turns: [
          {
            you: "move hydropump",
            foe: "move dragonclaw",
            note: "The terrain doesn't affect Hydro Pump, so you're making progress right away.",
          },
        ],
        why: "Hydro Pump does 40 to 47%, the same as without the terrain.",
        claims: [{ kind: "damage", move: "Hydro Pump", to: "Garchomp", min: 39, max: 48 }],
      },
    ],
    takeaway:
      "The right move changes with the field. Misty Terrain protects their Pokémon from your status too.",
  },
];
