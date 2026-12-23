Status: draft (for Zach to check)

# Learn: item uses

One of the two groups of lessons in the Learn section (`../site-structure/spec.md`); the other is
`battle-strategy.md`. Zach asked for it on 2026-12-23, to explain why certain items are better at certain
things. Each topic gets one scenario. Gen 9 6v6 singles, level 100.

The effects, matchups and damage ranges here were checked with `@pkmn/data` and `@smogon/calc`. As with battle
strategy, a test should recompute each claim when these are built.

## What each item is for

| Job | Items | The catch |
| --- | --- | --- |
| Hit harder | **Choice Band** and **Choice Specs** (1.5 times Attack or Special Attack) | Locked into one move until you switch |
| Hit harder and stay flexible | **Life Orb** (1.3 times damage) | Costs 10% health for each attack |
| Move first | **Choice Scarf** (1.5 times Speed) | Locked into one move, with no extra power |
| Last longer | **Leftovers** (heals 1/16 each turn) | Slow, so you have to stay in |
| Switch in freely | **Heavy-Duty Boots** (ignores hazards) | Does nothing if they have no hazards |
| Survive one hit | **Focus Sash** (survives at 1 HP) | Only from full health, and only once |
| Take special hits | **Assault Vest** (1.5 times Special Defense) | You can only pick attacking moves |
| Punish contact | **Rocky Helmet** (attacker loses 1/6) | Does nothing to moves that don't make contact |
| Bulk up a Pokémon that can still evolve | **Eviolite** (1.5 times both defenses) | Useless on a fully evolved Pokémon |
| Shrug off one status | **Lum Berry** | Works once |
| Dodge Ground moves | **Air Balloon** | Pops when any attack hits you |
| Longer weather or terrain | **Heat**, **Damp**, **Smooth** and **Icy Rock**, **Terrain Extender** (8 turns instead of 5) | No help to the holder itself |

## 1. Choice Scarf or Choice Specs

Your **Gholdengo** has a Timid nature and full Speed EVs. Your team hits hard enough, but nothing on it outruns
this week's **Iron Valiant** or **Zapdos**. Which item?

- **Choice Specs.** No. Make It Rain already knocks out Iron Valiant without it, and you'd still move second.
- **Choice Scarf.** Yes. Gholdengo goes from 293 Speed to 439. That passes Iron Valiant at 364 and Zapdos at 328,
  as long as they don't have a Scarf too.

**Lesson:** pick the item that fixes the actual problem. Extra power is wasted if you never get to move.

## 2. Life Orb or Choice Band

Your **Garchomp** wants to use Swords Dance and then attack. Which item?

- **Choice Band.** No. It gives the bigger boost, but using Swords Dance would lock you into Swords Dance.
- **Leftovers.** Not here. After one Swords Dance, Earthquake does 73 to 86% to a sturdy Magic Guard Clefable, so
  it survives and hits back.
- **Life Orb.** Yes. The same Earthquake now does 95 to 112%, and you can still change moves.

**Lesson:** Choice items suit Pokémon that attack right away. Life Orb suits those that need more than one move.

## 3. Heavy-Duty Boots

Your **Volcarona** will be switching in several times against a team with Stealth Rock. Which item?

- **Life Orb.** No. Volcarona loses half its health to Stealth Rock each time it enters, so it won't last long
  enough to use the power.
- **Leftovers.** No. Healing 1/16 a turn takes 8 turns to make up for one switch.
- **Heavy-Duty Boots.** Yes. It comes in at no cost, every time.

**Lesson:** the weaker a Pokémon is to Rock, and the more often it switches, the more Boots are worth.

## 4. Leftovers

Your **Great Tusk** will also be switching into that Stealth Rock, and it often stays in for a few turns. Which item?

- **Heavy-Duty Boots.** Not needed. Great Tusk resists Rock twice over, so Stealth Rock only does about 3%.
- **Leftovers.** Yes. One turn heals about 6%, which already more than covers it.

If they also had Spikes, Boots would be worth another look, since Spikes ignore type matchups.

**Lesson:** don't give every Pokémon Boots. Work out what hazards really cost each one.

## 5. Focus Sash

You're leading with **Glimmora** to set Stealth Rock. They might lead **Great Tusk**, which outruns it and knocks it
out in one hit with Earthquake. Which item?

- **Leftovers.** No. You can't heal after being knocked out in one hit.
- **Choice Scarf.** No. You'd move first, but you'd be locked into Stealth Rock afterwards.
- **Focus Sash.** Yes. Glimmora survives Earthquake at 1 HP and gets Stealth Rock up.

**Lesson:** Focus Sash is best on a frail lead, because it needs full health and hazards haven't been set yet.

## 6. Assault Vest

One of your Pokémon needs to take special hits better. Which one should hold Assault Vest?

- **Corviknight.** No. It couldn't use Roost or Defog, which are the reasons to bring it.
- **Clefable.** No. It would lose Moonlight.
- **Iron Hands.** Yes. It's happy with four attacks. With full HP EVs, a Timid Iron Valiant's Moonblast drops from
  79 to 93% down to 53 to 62%.

**Lesson:** Assault Vest belongs on Pokémon that have plenty of HP and don't miss their status moves.

## 7. Rocky Helmet

Your **Corviknight** will keep switching into **Scizor**, which uses U-turn and Bullet Punch. Neither hurts much.
Which item?

- **Assault Vest.** No. Both moves are physical, and you'd lose Roost.
- **Leftovers.** Fine, but Roost already handles healing.
- **Rocky Helmet.** Yes. Both moves make contact, so Scizor loses 1/6 of its health each time, even when U-turn
  takes it out of the battle.

**Lesson:** if they have to touch your Pokémon over and over, make them pay for it.
