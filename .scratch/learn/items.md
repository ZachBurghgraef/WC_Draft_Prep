Status: draft (for Zach to check)

# Learn: item uses

The playable versions are in `apps/web/src/lib/learn/lessons/items.ts`. Change a lesson there too; its tests check
every outcome with Showdown's simulator.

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
| Dodge Ground moves | **Air Balloon** | Announces itself, and pops when any attack hits you |
| Survive your worst matchup | **Type-resist berries**, such as **Chople** for Fighting (halve one super effective hit) | One type only, and works once |
| Boost a Paradox Pokémon | **Booster Energy** (highest stat goes up 30%, or 50% if it's Speed) | Works once, and ends when you switch out |
| Ignore side effects | **Covert Cloak** (blocks added effects of attacks) | Doesn't reduce damage or stop status moves |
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
- **Leftovers.** Not here. After one Swords Dance, Earthquake does 73 to 86% to a sturdy Magic Guard Clefable. Yours
  is facing one at 90% health, so it survives and hits back.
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

## 8. Booster Energy

Your **Iron Valiant**, at 60% health, is going to finish the game. Your opponent has two left, both at half health: a **Choice Scarf
Garchomp** with 499 Speed, and **Heatran**. Speed is Iron Valiant's highest stat, at 364. Which item?

- **Life Orb.** No. You already have enough power, but Garchomp moves first and Earthquake does at least 61%.
- **Choice Scarf.** No. You'd reach 546 Speed, but be locked into one move. Moonblast knocks out Garchomp and
  Heatran resists it.
- **Booster Energy.** Yes. It gives the same 546 Speed without the lock, so you can use Moonblast on Garchomp and
  then Close Combat on Heatran.

It's used up as soon as Iron Valiant comes in, and the boost ends when it leaves. Send it in when it can stay.

**Lesson:** Booster Energy is for one big entrance. Check which stat is highest, because that's the one it boosts.

## 9. Covert Cloak

Your **Corviknight** is your answer to **Garganacl** this week. Garganacl's Salt Cure does little damage at first, but then
takes a quarter of a Steel or Water type's health every turn. Which item?

- **Leftovers.** No. Healing 1/16 a turn doesn't keep up with losing 1/4.
- **Heavy-Duty Boots.** No. They only stop hazards.
- **Covert Cloak.** Yes. It blocks the salt completely, leaving only the hit itself, which does about 8 to 9% to a
  physically defensive Corviknight.

It also stops the flinch from Fake Out. It doesn't stop moves like Will-O-Wisp, where the status is the whole move.

**Lesson:** Covert Cloak is a pick for a particular opponent. Bring it when a side effect is what beats you.

## 10. Air Balloon

Your **Gholdengo** is at 70% health, facing a faster **Garchomp** at half health. Earthquake would knock you out,
and Make It Rain would knock Garchomp out. Which item do you wish you'd brought?

- **Leftovers.** No. It doesn't heal enough to survive Earthquake.
- **Focus Sash.** No. It only works from full health.
- **Air Balloon.** Yes. Earthquake can't hit you, so Garchomp's best option is something like Dragon Claw, which
  does 22 to 28%. You survive and knock it out.

That Dragon Claw pops the balloon, so the next Earthquake would hit.

**Lesson:** Air Balloon buys one safe turn against a Ground type. They can see it, so expect them to pop it first.

## 11. Type-resist berries

Your **Kingambit** has full HP and Attack EVs. It's at full health, facing a faster **Iron Valiant** with Close Combat,
which is four times effective. Your Iron Head knocks out a frail Iron Valiant in one hit. Which item?

- **Assault Vest.** No. Close Combat is physical, so it doesn't help.
- **Leftovers.** No. Close Combat does 167 to 197%, so you never get to heal.
- **Chople Berry.** Yes. It halves that hit to 84 to 99%. You survive, and Iron Head wins.

Unlike Air Balloon, they don't know about the berry until it works.

**Lesson:** a resist berry turns one losing matchup into a trade you win. Pick it for the attack you know is coming.
