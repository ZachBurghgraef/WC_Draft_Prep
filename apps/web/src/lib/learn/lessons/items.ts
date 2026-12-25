import type { Lesson } from "../types";
import {
  BULKY_ATTACKER,
  FAST_PHYSICAL,
  FAST_SPECIAL,
  PHYSICAL_WALL,
  SPECIAL_WALL,
} from "./spreads";

/** Item uses: one lesson per topic, in the order of `.scratch/learn/items.md`. */
export const ITEM_LESSONS: readonly Lesson[] = [
  {
    id: "choice-scarf-or-specs",
    group: "items",
    title: "Choice Scarf or Choice Specs",
    summary: "Power is wasted if you never get to move.",
    situation:
      "Your Gholdengo has a Timid nature and full Speed EVs. Your team hits hard enough, but nothing on it outruns this week's Iron Valiant or Zapdos.",
    question: "Which item?",
    you: [{ species: "Gholdengo", moves: ["Make It Rain", "Shadow Ball"], ...FAST_SPECIAL }],
    foe: [
      { species: "Iron Valiant", moves: ["Shadow Ball", "Moonblast"], ...FAST_SPECIAL },
      { species: "Zapdos", moves: ["Heat Wave"], ...FAST_SPECIAL },
    ],
    mistake: "specs",
    options: [
      {
        id: "specs",
        label: "Choice Specs",
        lead: { item: "Choice Specs" },
        turns: [
          {
            you: "move makeitrain",
            foe: "move shadowball",
            note: "You got the knockout, but Iron Valiant moved first and took more than half your health.",
          },
        ],
        why: "Make It Rain already knocks out Iron Valiant without Specs, and you still move second.",
        claims: [
          { kind: "first", species: "Iron Valiant" },
          { kind: "faints", species: "Iron Valiant" },
        ],
      },
      {
        id: "scarf",
        label: "Choice Scarf",
        best: true,
        lead: { item: "Choice Scarf" },
        turns: [
          {
            you: "move makeitrain",
            foe: "move shadowball",
            note: "You moved first and took nothing. The same knockout, with a healthy Gholdengo.",
          },
        ],
        why: "Gholdengo goes from 293 Speed to 439. That passes Iron Valiant at 364 and Zapdos at 328, as long as they don't have a Scarf too.",
        claims: [
          { kind: "first", species: "Gholdengo" },
          { kind: "faints", species: "Iron Valiant" },
        ],
      },
    ],
    takeaway:
      "Pick the item that fixes the actual problem. Extra power is wasted if you never get to move.",
  },
  {
    id: "life-orb-or-choice-band",
    group: "items",
    title: "Life Orb or Choice Band",
    summary: "Stay flexible when you need more than one move.",
    situation:
      "Your Garchomp wants to use Swords Dance and then attack. It's facing a sturdy Clefable with Magic Guard, at 90% health.",
    question: "Which item?",
    you: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Swords Dance", "Earthquake"],
        ...FAST_PHYSICAL,
      },
    ],
    foe: [
      {
        species: "Clefable",
        ability: "Magic Guard",
        moves: ["Moonblast"],
        health: 90,
        evs: { hp: 252, def: 252 },
        nature: "Bold",
      },
    ],
    mistake: "band",
    options: [
      {
        id: "band",
        label: "Choice Band",
        lead: { item: "Choice Band" },
        turns: [
          {
            you: "move swordsdance",
            foe: "move moonblast",
            note: "Your Attack doubled, but Choice Band just locked you into Swords Dance.",
          },
          {
            you: "move swordsdance",
            foe: "move moonblast",
            note: "All you can do is dance again. You never get to use the power.",
          },
        ],
        why: "It gives the bigger boost, but Swords Dance would be the only move you could use.",
        claims: [{ kind: "survives", species: "Clefable" }],
      },
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move swordsdance",
            foe: "move moonblast",
            note: "You're free to attack next turn, and Leftovers heals a little.",
          },
          {
            you: "move earthquake",
            foe: "move moonblast",
            note: "So close. Clefable survives and hits back.",
          },
        ],
        why: "After one Swords Dance, Earthquake does 73 to 86% to this Clefable. It's not quite enough.",
        claims: [
          { kind: "damage", move: "Earthquake", to: "Clefable", min: 72, max: 87 },
          { kind: "survives", species: "Clefable" },
        ],
      },
      {
        id: "life-orb",
        label: "Life Orb",
        best: true,
        lead: { item: "Life Orb" },
        turns: [
          {
            you: "move swordsdance",
            foe: "move moonblast",
            note: "Same start, but you aren't locked into anything.",
          },
          {
            you: "move earthquake",
            foe: "move moonblast",
            note: "This Earthquake hits much harder and finishes Clefable. Life Orb took 10% of your health for it.",
          },
        ],
        why: "The same Earthquake now does 95 to 112%, and you can still change moves.",
        claims: [
          { kind: "faints", species: "Clefable" },
          { kind: "survives", species: "Garchomp" },
        ],
      },
    ],
    takeaway:
      "Choice items suit Pokémon that attack right away. Life Orb suits those that need more than one move.",
  },
  {
    id: "heavy-duty-boots",
    group: "items",
    title: "Heavy-Duty Boots",
    summary: "Switch in for free, every time.",
    situation:
      "Your Volcarona will be switching in several times against a team that has set Stealth Rock. Volcarona is four times weak to Rock.",
    question: "Which item?",
    you: [
      { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
      { species: "Volcarona", moves: ["Quiver Dance"], ...FAST_SPECIAL },
    ],
    foe: [{ species: "Toxapex", moves: ["Recover"], ...PHYSICAL_WALL }],
    field: { stealthRock: true },
    mistake: "life-orb",
    options: [
      {
        id: "life-orb",
        label: "Life Orb",
        you: [
          { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
          { species: "Volcarona", moves: ["Quiver Dance"], item: "Life Orb", ...FAST_SPECIAL },
        ],
        turns: [
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "Half its health is gone, and it hasn't done anything yet.",
          },
          {
            you: "switch Corviknight",
            foe: "move recover",
            note: "You bring it back out to save it for later.",
          },
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "The second entry finishes it. Volcarona never made a move.",
          },
        ],
        why: "Volcarona loses half its health to Stealth Rock each time it enters, so it won't last long enough to use the power.",
        claims: [{ kind: "faints", species: "Volcarona" }],
      },
      {
        id: "leftovers",
        label: "Leftovers",
        you: [
          { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
          { species: "Volcarona", moves: ["Quiver Dance"], item: "Leftovers", ...FAST_SPECIAL },
        ],
        turns: [
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "Half its health is gone, and Leftovers gave back a sliver.",
          },
          {
            you: "switch Corviknight",
            foe: "move recover",
            note: "Out it goes again.",
          },
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "It barely survives this time, but it's too weak to be useful.",
          },
        ],
        why: "Healing 1/16 a turn takes 8 turns to make up for one switch.",
        claims: [],
      },
      {
        id: "boots",
        label: "Heavy-Duty Boots",
        best: true,
        you: [
          { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
          {
            species: "Volcarona",
            moves: ["Quiver Dance"],
            item: "Heavy-Duty Boots",
            ...FAST_SPECIAL,
          },
        ],
        turns: [
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "It walks right over the rocks.",
          },
          {
            you: "switch Corviknight",
            foe: "move recover",
            note: "Switch out whenever you like.",
          },
          {
            you: "switch Volcarona",
            foe: "move recover",
            note: "Back in at full health, ready to use Quiver Dance.",
          },
        ],
        why: "It comes in at no cost, every time.",
        claims: [{ kind: "survives", species: "Volcarona" }],
      },
    ],
    takeaway:
      "The weaker a Pokémon is to Rock, and the more often it switches, the more Boots are worth.",
  },
  {
    id: "leftovers",
    group: "items",
    title: "Leftovers",
    summary: "Not everyone needs Boots.",
    situation:
      "Your Great Tusk will also be switching into Stealth Rock, and it often stays in for a few turns.",
    question: "Which item?",
    you: [
      { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
      { species: "Great Tusk", moves: ["Bulk Up"], ...PHYSICAL_WALL },
    ],
    foe: [{ species: "Toxapex", moves: ["Poison Jab", "Recover"], ...PHYSICAL_WALL }],
    field: { stealthRock: true },
    mistake: "boots",
    options: [
      {
        id: "boots",
        label: "Heavy-Duty Boots",
        you: [
          { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
          {
            species: "Great Tusk",
            moves: ["Bulk Up"],
            item: "Heavy-Duty Boots",
            ...PHYSICAL_WALL,
          },
        ],
        turns: [
          {
            you: "switch Great Tusk",
            foe: "move poisonjab",
            note: "The Boots saved you about 3%. That's all Stealth Rock does to Great Tusk.",
          },
          {
            you: "move bulkup",
            foe: "move poisonjab",
            note: "From here on, the Boots do nothing while the damage adds up.",
          },
          { you: "move bulkup", foe: "move poisonjab", note: "Remember this health bar." },
        ],
        why: "Great Tusk resists Rock twice over, so it hardly notices Stealth Rock.",
        claims: [],
      },
      {
        id: "leftovers",
        label: "Leftovers",
        best: true,
        you: [
          { species: "Corviknight", moves: ["Roost"], ...PHYSICAL_WALL },
          { species: "Great Tusk", moves: ["Bulk Up"], item: "Leftovers", ...PHYSICAL_WALL },
        ],
        turns: [
          {
            you: "switch Great Tusk",
            foe: "move poisonjab",
            note: "The rocks took about 3%, and one turn of Leftovers already healed 6%.",
          },
          {
            you: "move bulkup",
            foe: "move poisonjab",
            note: "It heals again, and again next turn.",
          },
          {
            you: "move bulkup",
            foe: "move poisonjab",
            note: "Same turns, same attacks, and you have more health left.",
          },
        ],
        why: "One turn of healing more than covers the rocks. If they also had Spikes, Boots would be worth another look, since Spikes ignore type matchups.",
        claims: [],
      },
    ],
    takeaway: "Don't give every Pokémon Boots. Work out what hazards really cost each one.",
  },
  {
    id: "focus-sash",
    group: "items",
    title: "Focus Sash",
    summary: "Guarantee your lead does its job.",
    situation:
      "You're leading with Glimmora to set Stealth Rock. They lead Great Tusk, which is faster and knocks it out in one hit with Earthquake.",
    question: "Which item?",
    you: [
      {
        species: "Glimmora",
        ability: "Toxic Debris",
        moves: ["Stealth Rock", "Mortal Spin"],
        ...FAST_SPECIAL,
      },
    ],
    foe: [{ species: "Great Tusk", moves: ["Earthquake"], ...FAST_PHYSICAL }],
    mistake: "leftovers",
    options: [
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move stealthrock",
            foe: "move earthquake",
            note: "Glimmora is gone before it could set Stealth Rock.",
          },
        ],
        why: "You can't heal after being knocked out in one hit.",
        claims: [
          { kind: "faints", species: "Glimmora" },
          { kind: "first", species: "Great Tusk" },
        ],
      },
      {
        id: "scarf",
        label: "Choice Scarf",
        lead: { item: "Choice Scarf" },
        turns: [
          {
            you: "move stealthrock",
            foe: "move earthquake",
            note: "The rocks are up, but Glimmora still fainted. Had it lived, it would be locked into Stealth Rock.",
          },
        ],
        why: "You'd move first, but you'd be locked into Stealth Rock afterwards.",
        claims: [
          { kind: "first", species: "Glimmora" },
          { kind: "faints", species: "Glimmora" },
        ],
      },
      {
        id: "sash",
        label: "Focus Sash",
        best: true,
        lead: { item: "Focus Sash" },
        turns: [
          {
            you: "move stealthrock",
            foe: "move earthquake",
            note: "Glimmora hangs on at 1 HP, sets Stealth Rock, and is free to pick any move next turn.",
          },
        ],
        why: "From full health, Focus Sash turns a knockout into 1 HP.",
        claims: [{ kind: "survives", species: "Glimmora" }],
      },
    ],
    takeaway:
      "Focus Sash is best on a frail lead, because it needs full health and hazards haven't been set yet.",
  },
  {
    id: "assault-vest",
    group: "items",
    title: "Assault Vest",
    summary: "For Pokémon that don't miss their status moves.",
    situation:
      "One of your Pokémon needs to take special hits better, such as Moonblast from this Iron Valiant. Assault Vest raises Special Defense by half, but its holder can only pick attacking moves.",
    question: "Which one should hold it?",
    you: [
      {
        species: "Iron Hands",
        moves: ["Drain Punch", "Wild Charge"],
        item: "Assault Vest",
        ...BULKY_ATTACKER,
      },
    ],
    foe: [{ species: "Iron Valiant", moves: ["Moonblast", "Thunderbolt"], ...FAST_SPECIAL }],
    mistake: "corviknight",
    options: [
      {
        id: "corviknight",
        label: "Corviknight",
        you: [
          {
            species: "Corviknight",
            moves: ["Body Press", "Roost", "Defog"],
            item: "Assault Vest",
            ...SPECIAL_WALL,
          },
        ],
        turns: [
          {
            you: "move bodypress",
            foe: "move thunderbolt",
            note: "It took the hit, but now it needs to heal, and Assault Vest won't let it use Roost.",
          },
          {
            you: "move bodypress",
            foe: "move thunderbolt",
            note: "All it can do is attack until it runs out of health.",
          },
        ],
        why: "It couldn't use Roost or Defog, which are the reasons to bring it.",
        claims: [],
      },
      {
        id: "clefable",
        label: "Clefable",
        you: [
          {
            species: "Clefable",
            ability: "Magic Guard",
            moves: ["Flamethrower", "Moonlight"],
            item: "Assault Vest",
            evs: { hp: 252, spd: 252 },
            nature: "Calm",
          },
        ],
        turns: [
          {
            you: "move flamethrower",
            foe: "move moonblast",
            note: "Clefable takes it well, but it can't use Moonlight to heal.",
          },
          {
            you: "move flamethrower",
            foe: "move moonblast",
            note: "The damage only ever adds up.",
          },
        ],
        why: "It would lose Moonlight, and Clefable without healing doesn't last.",
        claims: [],
      },
      {
        id: "iron-hands",
        label: "Iron Hands",
        best: true,
        turns: [
          {
            you: "move wildcharge",
            foe: "move moonblast",
            note: "It takes a super effective hit, stays standing and hits back hard.",
          },
        ],
        why: "It's happy with four attacks. With full HP EVs, a Timid Iron Valiant's Moonblast drops from 79 to 93% down to 53 to 62%.",
        claims: [
          { kind: "damage", move: "Moonblast", to: "Iron Hands", min: 52, max: 63 },
          { kind: "survives", species: "Iron Hands" },
        ],
      },
    ],
    takeaway:
      "Assault Vest belongs on Pokémon that have plenty of HP and don't miss their status moves.",
  },
  {
    id: "rocky-helmet",
    group: "items",
    title: "Rocky Helmet",
    summary: "Make them pay for touching you.",
    situation:
      "Your Corviknight will keep switching into Scizor, which uses U-turn and Bullet Punch. Neither hurts much.",
    question: "Which item?",
    you: [{ species: "Corviknight", moves: ["Roost", "Brave Bird"], ...PHYSICAL_WALL }],
    foe: [
      {
        species: "Scizor",
        ability: "Technician",
        moves: ["Bullet Punch", "U-turn"],
        ...BULKY_ATTACKER,
      },
      { species: "Heatran", moves: ["Magma Storm"], ...FAST_SPECIAL },
    ],
    mistake: "vest",
    options: [
      {
        id: "vest",
        label: "Assault Vest",
        lead: { item: "Assault Vest" },
        turns: [
          {
            you: "move bravebird",
            foe: "move bulletpunch",
            note: "Bullet Punch is physical, so the extra Special Defense did nothing, and you can't use Roost.",
          },
          {
            you: "move bravebird",
            foe: "move uturn",
            note: "Scizor hits you again and is about to leave.",
          },
          { foe: "switch Heatran", note: "It walks away, having paid nothing for the contact." },
        ],
        why: "Both of its moves are physical, and you'd lose Roost.",
        claims: [],
      },
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move roost",
            foe: "move bulletpunch",
            note: "You stay healthy, but Roost was already doing that.",
          },
          {
            you: "move roost",
            foe: "move uturn",
            note: "Scizor keeps its momentum.",
          },
          { foe: "switch Heatran", note: "It leaves with the same health it came in with." },
        ],
        why: "It's fine, but Roost already handles healing.",
        claims: [],
      },
      {
        id: "helmet",
        label: "Rocky Helmet",
        best: true,
        lead: { item: "Rocky Helmet" },
        turns: [
          {
            you: "move roost",
            foe: "move bulletpunch",
            note: "Bullet Punch makes contact, so Scizor loses 1/6 of its health.",
          },
          {
            you: "move roost",
            foe: "move uturn",
            note: "U-turn makes contact too, so it pays again on the way out.",
          },
          {
            foe: "switch Heatran",
            note: "Scizor lost a third of its health, and you never attacked it.",
          },
        ],
        why: "Both moves make contact, so Scizor loses 1/6 of its health each time.",
        claims: [],
      },
    ],
    takeaway: "If they have to touch your Pokémon over and over, make them pay for it.",
  },
  {
    id: "booster-energy",
    group: "items",
    title: "Booster Energy",
    summary: "One big entrance, with no lock.",
    situation:
      "Your Iron Valiant is at 60% health and has to finish the game. Your opponent has two left, both at half health: a Choice Scarf Garchomp with 499 Speed, and Heatran. Speed is Iron Valiant's highest stat, at 364.",
    question: "Which item?",
    you: [
      {
        species: "Iron Valiant",
        moves: ["Moonblast", "Close Combat"],
        health: 60,
        ...FAST_SPECIAL,
      },
    ],
    foe: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Poison Jab"],
        item: "Choice Scarf",
        health: 50,
        ...FAST_PHYSICAL,
      },
      { species: "Heatran", moves: ["Flash Cannon", "Magma Storm"], health: 50, ...FAST_SPECIAL },
    ],
    mistake: "life-orb",
    options: [
      {
        id: "life-orb",
        label: "Life Orb",
        lead: { item: "Life Orb" },
        turns: [
          {
            you: "move moonblast",
            foe: "move earthquake",
            note: "Garchomp moved first and knocked you out. You had enough power, but not the Speed to use it.",
          },
        ],
        why: "Garchomp's Choice Scarf takes it to 499 Speed, well past your 364.",
        claims: [
          { kind: "first", species: "Garchomp" },
          { kind: "faints", species: "Iron Valiant" },
        ],
      },
      {
        id: "scarf",
        label: "Choice Scarf",
        lead: { item: "Choice Scarf" },
        turns: [
          {
            you: "move moonblast",
            foe: "move earthquake",
            note: "You're faster with 546 Speed, and Garchomp is out.",
          },
          { foe: "switch Heatran", note: "Heatran comes in, and you're locked into Moonblast." },
          {
            you: "move moonblast",
            foe: "move flashcannon",
            note: "Heatran resists it and knocks you out. Close Combat would have won, but you couldn't pick it.",
          },
        ],
        why: "The Speed is right, but you need two different moves to win.",
        claims: [
          { kind: "faints", species: "Garchomp" },
          { kind: "survives", species: "Heatran" },
          { kind: "faints", species: "Iron Valiant" },
        ],
      },
      {
        id: "booster",
        label: "Booster Energy",
        best: true,
        lead: { item: "Booster Energy" },
        turns: [
          {
            you: "move moonblast",
            foe: "move earthquake",
            note: "The same 546 Speed, so Moonblast knocks Garchomp out first.",
          },
          { foe: "switch Heatran", note: "Heatran comes in, and this time you can change moves." },
          {
            you: "move closecombat",
            foe: "move flashcannon",
            note: "Close Combat finishes Heatran, and the game.",
          },
        ],
        why: "It gives the Speed without the lock. It's used up as soon as Iron Valiant comes in, and the boost ends when it leaves, so send it in when it can stay.",
        claims: [
          { kind: "first", species: "Iron Valiant" },
          { kind: "faints", species: "Garchomp" },
          { kind: "faints", species: "Heatran" },
          { kind: "survives", species: "Iron Valiant" },
        ],
      },
    ],
    takeaway:
      "Booster Energy is for one big entrance. Check which stat is highest, because that's the one it boosts.",
  },
  {
    id: "covert-cloak",
    group: "items",
    title: "Covert Cloak",
    summary: "Block the side effect that beats you.",
    situation:
      "Your Corviknight is your answer to Garganacl this week. Garganacl's Salt Cure does little damage at first, but then takes a quarter of a Steel or Water type's health every turn.",
    question: "Which item?",
    you: [{ species: "Corviknight", moves: ["Iron Head", "Roost"], ...PHYSICAL_WALL }],
    foe: [
      {
        species: "Garganacl",
        ability: "Purifying Salt",
        moves: ["Salt Cure", "Recover"],
        ...PHYSICAL_WALL,
      },
    ],
    mistake: "leftovers",
    options: [
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move ironhead",
            foe: "move saltcure",
            note: "The hit was small, but Corviknight is now salted.",
          },
          {
            you: "move ironhead",
            foe: "move recover",
            note: "Another quarter is gone, and Garganacl didn't even attack.",
          },
        ],
        why: "Healing 1/16 a turn doesn't keep up with losing 1/4.",
        claims: [],
      },
      {
        id: "boots",
        label: "Heavy-Duty Boots",
        lead: { item: "Heavy-Duty Boots" },
        turns: [
          {
            you: "move ironhead",
            foe: "move saltcure",
            note: "Salt Cure sticks. Boots only stop hazards.",
          },
          {
            you: "move ironhead",
            foe: "move recover",
            note: "Your answer to Garganacl is losing to it.",
          },
        ],
        why: "They only stop hazards, and Salt Cure isn't one.",
        claims: [],
      },
      {
        id: "cloak",
        label: "Covert Cloak",
        best: true,
        lead: { item: "Covert Cloak" },
        turns: [
          {
            you: "move ironhead",
            foe: "move saltcure",
            note: "Only the hit itself. The salt never takes hold.",
          },
          {
            you: "move ironhead",
            foe: "move recover",
            note: "Corviknight is nearly full, and it can keep this up all game.",
          },
        ],
        why: "The hit alone does about 8 to 9%. Covert Cloak also stops the flinch from Fake Out, but not moves like Will-O-Wisp, where the status is the whole move.",
        claims: [{ kind: "damage", move: "Salt Cure", to: "Corviknight", min: 7, max: 10 }],
      },
    ],
    takeaway:
      "Covert Cloak is a pick for a particular opponent. Bring it when a side effect is what beats you.",
  },
  {
    id: "air-balloon",
    group: "items",
    title: "Air Balloon",
    summary: "One safe turn against a Ground type.",
    situation:
      "Your Gholdengo is at 70% health, facing a faster Garchomp at half health. Earthquake would knock you out, and Make It Rain would knock Garchomp out.",
    question: "Which item do you wish you'd brought?",
    you: [{ species: "Gholdengo", moves: ["Make It Rain"], health: 70, ...FAST_SPECIAL }],
    foe: [
      {
        species: "Garchomp",
        ability: "Rough Skin",
        moves: ["Earthquake", "Dragon Claw"],
        health: 50,
        ...FAST_PHYSICAL,
      },
    ],
    mistake: "leftovers",
    options: [
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move makeitrain",
            foe: "move earthquake",
            note: "Earthquake knocks you out before you can move.",
          },
        ],
        why: "It doesn't heal enough to survive Earthquake.",
        claims: [{ kind: "faints", species: "Gholdengo" }],
      },
      {
        id: "sash",
        label: "Focus Sash",
        lead: { item: "Focus Sash" },
        turns: [
          {
            you: "move makeitrain",
            foe: "move earthquake",
            note: "The Sash did nothing, because you weren't at full health.",
          },
        ],
        why: "It only works from full health.",
        claims: [{ kind: "faints", species: "Gholdengo" }],
      },
      {
        id: "balloon",
        label: "Air Balloon",
        best: true,
        lead: { item: "Air Balloon" },
        turns: [
          {
            you: "move makeitrain",
            foe: "move dragonclaw",
            note: "They can see the balloon, so they use Dragon Claw instead. It pops the balloon, but you survive and knock Garchomp out.",
          },
        ],
        why: "Dragon Claw only does 22 to 28%. The balloon is gone now, so the next Earthquake would hit.",
        claims: [
          { kind: "damage", move: "Dragon Claw", to: "Gholdengo", min: 21, max: 29 },
          { kind: "faints", species: "Garchomp" },
        ],
      },
    ],
    takeaway:
      "Air Balloon buys one safe turn against a Ground type. They can see it, so expect them to pop it first.",
  },
  {
    id: "type-resist-berries",
    group: "items",
    title: "Type-resist berries",
    summary: "Survive the one hit you know is coming.",
    situation:
      "Your Kingambit has full HP and Attack EVs. It's at full health, facing a faster Iron Valiant with Close Combat, which is four times effective. Your Iron Head knocks Iron Valiant out in one hit.",
    question: "Which item?",
    you: [
      {
        species: "Kingambit",
        ability: "Supreme Overlord",
        moves: ["Iron Head"],
        ...BULKY_ATTACKER,
      },
    ],
    foe: [{ species: "Iron Valiant", moves: ["Close Combat"], ...FAST_PHYSICAL }],
    mistake: "vest",
    options: [
      {
        id: "vest",
        label: "Assault Vest",
        lead: { item: "Assault Vest" },
        turns: [
          {
            you: "move ironhead",
            foe: "move closecombat",
            note: "Close Combat is physical, so the Vest didn't help at all.",
          },
        ],
        why: "Assault Vest only raises Special Defense.",
        claims: [{ kind: "faints", species: "Kingambit" }],
      },
      {
        id: "leftovers",
        label: "Leftovers",
        lead: { item: "Leftovers" },
        turns: [
          {
            you: "move ironhead",
            foe: "move closecombat",
            note: "You never got to heal.",
          },
        ],
        why: "Close Combat does 167 to 197%, so there's no health left to add to.",
        claims: [{ kind: "faints", species: "Kingambit" }],
      },
      {
        id: "chople",
        label: "Chople Berry",
        best: true,
        lead: { item: "Chople Berry" },
        turns: [
          {
            you: "move ironhead",
            foe: "move closecombat",
            note: "The berry halved the hit. Kingambit survives, and Iron Head wins the matchup.",
          },
        ],
        why: "It cuts the hit to 84 to 99%. Unlike Air Balloon, they don't know about the berry until it works.",
        claims: [
          { kind: "damage", move: "Close Combat", to: "Kingambit", min: 83, max: 100 },
          { kind: "survives", species: "Kingambit" },
          { kind: "faints", species: "Iron Valiant" },
        ],
      },
    ],
    takeaway:
      "A resist berry turns one losing matchup into a trade you win. Pick it for the attack you know is coming.",
  },
];
