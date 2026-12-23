Status: draft (first set, for Zach to check)

# Learn: battling fundamentals

The first scenarios for the Learn section (`../site-structure/spec.md`), one for each topic (Zach, 2026-12-23).
Zach chose the first four topics and said the double switching scenario is the right level. Gen 9 6v6 singles,
level 100.

Every matchup, Speed stat and damage range here was checked with `@pkmn/data` and `@smogon/calc`. When these
are built, store the Pokémon and moves as data and let a test recompute each claim, so a Showdown update
can't leave a wrong lesson behind.

## 1. Switching defensively

Your **Heatran** is facing **Great Tusk**. On your bench: **Corviknight** and **Toxapex**. What do you do?

- **Stay in and attack.** No. Heatran is four times weak to Ground, and Great Tusk is faster at the same
  investment. Headlong Rush knocks Heatran out from full health.
- **Switch to Toxapex.** No. It's sturdy, but its Poison type makes it weak to Ground.
- **Switch to Corviknight.** Yes. Flying makes it immune to Ground, and Fighting moves only hit it neutrally.

**Lesson:** the best switch-in takes nothing from the move you expect. Look for an immunity first, then a resist.

## 2. Double switching

A double switch means switching because you expect *them* to switch, so your new Pokémon meets theirs.

Your **Great Tusk** is facing **Heatran**. Your opponent has a healthy **Corviknight**, and they've brought it
in on your Ground moves twice already. You have **Rotom-Wash** on the bench. What do you do?

- **Headlong Rush.** Right if Heatran stays, but it does nothing to Corviknight, and they've shown you the pattern.
- **Switch to Rotom-Wash.** Yes. If Corviknight comes in, you threaten it with Electric right away. If
  Heatran stays, Rotom-Wash resists Fire and Steel and is immune to Earth Power through Levitate.

**Lesson:** before doubling, ask what happens if you're wrong. The best doubles are fine either way.

## 3. Offensive coverage

STAB is the 1.5 times bonus a Pokémon gets on moves of its own type. Coverage is the moves you add to hit
what resists those.

Your **Garchomp** has Earthquake and Dragon Claw. This week's opponent has **Corviknight**, **Rillaboom** and
**Clefable**. Which third attack helps most?

- **Crunch.** No. It's neutral at best, and Clefable resists it.
- **Stone Edge.** Not here. It only hits all three neutrally.
- **Fire Fang.** Yes. It hits Corviknight and Rillaboom for double. Corviknight was immune to Earthquake and
  resisted Dragon Claw, so before this you couldn't touch it.

**Lesson:** good coverage is about their **Roster**. Ask which of their Pokémon can sit in front of you all day.

## 4. Speed tiers

A speed tier is a group of Pokémon with similar Speed. Knowing them tells you who moves first before you find
out the hard way.

Your **Garchomp** (base 102) is facing **Zapdos** (base 100). Your Garchomp has full Speed EVs and an Adamant
nature. Do you move first?

- **Always, because 102 beats 100.** No.
- **Only if Zapdos isn't running full Speed with a Speed nature.** Yes. Your Garchomp has 303 Speed. Zapdos
  reaches 328 with Timid but only 299 without it.
- **Never.** No.

With a Jolly nature Garchomp would have 333 and always win this race, unless Zapdos holds a Choice Scarf.

**Lesson:** base Speed gives you the order when both invest the same. Nature and EVs decide close matchups.

## 5. Entry hazards

Hazards such as Stealth Rock hurt Pokémon each time they switch in.

Your **Garchomp** is facing **Toxapex**, which is weak to your Earthquake. Their team also has **Corviknight**,
**Volcarona** and **Dragonite**. You expect a switch to Corviknight. What do you do?

- **Earthquake.** Not here. Corviknight is immune, so if you're right the turn is wasted.
- **Swords Dance.** Tempting, but you'd be boosting in front of a Pokémon that is immune to your main attack.
- **Stealth Rock.** Yes. It works whoever comes in, and Volcarona now loses half its health each time it enters.

**Lesson:** the best time to set hazards is when they're about to switch. You get them for free.

## 6. Sacrificing a Pokémon

Letting a Pokémon faint gives you a free switch: the next one comes in without taking a hit.

Your **Toxapex** is at 6% health, facing a healthy **Iron Valiant** that uses Moonblast. Your **Choice Band
Scizor** is at 25%. Its Bullet Punch moves first and knocks out Iron Valiant. How do you get Scizor in?

- **Switch to Scizor now.** No. Moonblast does 26 to 31% to it on the way in, so it faints before it can attack.
- **Leave Toxapex in to faint.** Yes. Scizor then comes in untouched and wins with Bullet Punch.

**Lesson:** a Pokémon that's nearly gone can still buy a safe entry for the one that wins the game.

## 7. Set-up moves

Moves such as Swords Dance trade a turn for more power.

Your **Garchomp** knows Swords Dance. It's facing a **Zapdos** whose Choice Specs lock it into Thunderbolt. What do you do?

- **Earthquake.** No. Zapdos is part Flying, so it's immune.
- **Swords Dance.** Yes. Garchomp is immune to Electric, so Zapdos can't hurt it without switching out first.

**Lesson:** set up when they can't punish you: when they're locked into a weak move, or have to switch.

## Ideas for more topics

1. **Win conditions:** which of your Pokémon can finish the game, and what has to go first.
2. **Priority moves:** finishing off faster Pokémon.
3. **Terastallizing:** using it to survive or to break through, and who to name as your **Tera Captains**.
4. **Status:** what burn, paralysis and poison each shut down.
5. **Reading their team:** guessing roles and items from the **Roster** before turn one.
