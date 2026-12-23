Status: draft (first set, for Zach to check)

# Learn: battling fundamentals

The first scenarios for the Learn section (`../site-structure/spec.md`). Zach chose the four topics on
2026-12-23: switching defensively, double switching, offensive coverage and speed tiers. There are three
scenarios for each. Gen 9 6v6 singles, level 100.

Every matchup, Speed stat and damage range here was checked with `@pkmn/data` and `@smogon/calc`. When these
are built, store the Pokémon and moves as data and let a test recompute each claim, so a Showdown update
can't leave a wrong lesson behind.

## 1. Switching defensively

### 1.1 Find the immunity

Your **Heatran** is facing **Great Tusk**. On your bench: **Corviknight** and **Toxapex**. What do you do?

- **Stay in and attack.** No. Heatran is four times weak to Ground, and Great Tusk is faster at the same
  investment. Headlong Rush knocks Heatran out from full health.
- **Switch to Toxapex.** No. It's sturdy, but its Poison type makes it weak to Ground.
- **Switch to Corviknight.** Yes. Flying makes it immune to Ground, and Fighting moves only hit it neutrally.

**Lesson:** the best switch-in takes nothing from the move you expect. Look for an immunity first, then a resist.

### 1.2 Check both of their types

Your **Garchomp** is facing **Weavile**, which attacks with Ice and Dark. On your bench: **Gholdengo**,
**Great Tusk** and **Scizor**. Who comes in?

- **Gholdengo.** No. It resists Ice, but Dark hits it for double.
- **Great Tusk.** No. It resists Dark, but Ice hits it for double.
- **Scizor.** Yes. It resists Ice and takes Dark neutrally, so no guess from your opponent hurts it badly.

**Lesson:** they choose the move after you choose the switch-in. Pick the one with no bad outcome, not the
one with the best single matchup.

### 1.3 Count the hazards

**Stealth Rock** is on your side. Your **Rillaboom** is facing **Corviknight**, which has shown Brave Bird,
U-turn, Roost and Iron Defense. On your bench at full health: **Volcarona** and **Heatran**, neither
holding Heavy-Duty Boots. Who comes in?

- **Volcarona.** No. It threatens Corviknight with Fire, but it's four times weak to Rock, so it loses half
  its health just by coming in, and Flying hits it for double.
- **Heatran.** Yes. It also threatens with Fire, loses only an eighth to Stealth Rock, and resists both Flying and Bug.

**Lesson:** a switch costs whatever the hazards take plus whatever the move does. Add both before you choose.

## 2. Double switching

A double switch means switching because you expect *them* to switch, so your new Pokémon meets theirs.

### 2.1 The safe double

Your **Great Tusk** is facing **Heatran**. Your opponent has a healthy **Corviknight**, and they've brought it
in on your Ground moves twice already. You have **Rotom-Wash** on the bench. What do you do?

- **Headlong Rush.** Right if Heatran stays, but it does nothing to Corviknight, and they've shown you the pattern.
- **Switch to Rotom-Wash.** Yes. If Corviknight comes in, you threaten it with Electric right away. If
  Heatran stays, Rotom-Wash resists Fire and Steel and is immune to Earth Power through Levitate.

**Lesson:** before doubling, ask what happens if you're wrong. The best doubles are fine either way.

### 2.2 When not to double

Your **Weavile** is facing a **Dragapult** at 30% health. You think they'll switch to **Clefable**. Your
**Gholdengo** beats Clefable. What do you do?

- **Double to Gholdengo.** No. If Dragapult stays, Shadow Ball takes well over half of Gholdengo's health.
- **Ice Shard.** Yes. It moves first and does about 50 to 59% to an uninvested Dragapult, so it's a sure
  knockout at 30%. If Clefable comes in instead, you've lost very little.

**Lesson:** don't predict when the obvious move already wins. Make them pay for staying first.

### 2.3 Let a pivot move do the guessing

Your **Scizor** is facing **Clefable**. They might stay, or switch to **Heatran**. Your **Great Tusk** is on
the bench. What do you do?

- **Bullet Punch.** Good if Clefable stays, but Heatran takes a quarter of the damage and then threatens Scizor with Fire.
- **Switch straight to Great Tusk.** Risky. It's perfect against Heatran, but if Clefable stays, its Fairy
  moves hit Great Tusk for double.
- **U-turn.** Yes. They commit first. If Heatran comes in, you bring Great Tusk. If Clefable stays, you pick
  something that handles Clefable instead.

**Lesson:** U-turn and Volt Switch give you a double switch without having to guess.

## 3. Offensive coverage

STAB is the 1.5 times bonus a Pokémon gets on moves of its own type. Coverage is the moves you add to hit
what resists those.

### 3.1 Cover what walls you

Your **Garchomp** has Earthquake and Dragon Claw. This week's opponent has **Corviknight**, **Rillaboom** and
**Clefable**. Which third attack helps most?

- **Crunch.** No. It's neutral at best, and Clefable resists it.
- **Stone Edge.** Not here. It only hits all three neutrally.
- **Fire Fang.** Yes. It hits Corviknight and Rillaboom for double. Corviknight was immune to Earthquake and
  resisted Dragon Claw, so before this you couldn't touch it.

**Lesson:** good coverage is about their **Roster**. Ask which of their Pokémon can sit in front of you all day.

### 3.2 Pick types that work together

You can give a special attacker two attacking types. Which pair is resisted by fewer Pokémon?

- **Fire and Grass.** 102 of the 860 Pokémon in Scarlet and Violet resist both.
- **Ice and Electric.** Yes. Only 5 do.

**Lesson:** two types are good together when whatever resists one is hit by the other. That matters more than how
many types each hits for double. (Counts are by type only and ignore abilities. Forms count separately.)

### 3.3 Super effective isn't always stronger

Your **Choice Scarf Garchomp** is facing **Weavile** and moves first. Which hits harder: Earthquake, which is
neutral, or Fire Fang, which is super effective?

- **Fire Fang.** No. 65 power, doubled, is 130.
- **Earthquake.** Yes. 100 power with STAB is 150. It does 82 to 97%, against 72 to 85% for Fire Fang.

**Lesson:** multiply before you click. A strong STAB move often beats weak coverage, even when the weak move is
super effective.

## 4. Speed tiers

A speed tier is a group of Pokémon with similar Speed. Knowing them tells you who moves first before you find
out the hard way.

### 4.1 Base Speed isn't the whole story

Your **Garchomp** (base 102) is facing **Zapdos** (base 100). Your Garchomp has full Speed EVs and an Adamant
nature. Do you move first?

- **Always, because 102 beats 100.** No.
- **Only if Zapdos isn't running full Speed with a Speed nature.** Yes. Your Garchomp has 303 Speed. Zapdos
  reaches 328 with Timid but only 299 without it.
- **Never.** No.

With a Jolly nature Garchomp would have 333 and always win this race, unless Zapdos holds a Choice Scarf.

**Lesson:** base Speed gives you the order when both invest the same. Nature and EVs decide close matchups.

### 4.2 Spot the Choice Scarf

Your full Speed **Weavile** has 383 Speed. Their **Garchomp** has used no boosting move, and it just moved
before you with Earthquake, which has no priority. What did you learn?

- **Garchomp is naturally faster.** No. The most it can reach is 333.
- **It's holding a Choice Scarf.** Yes. A scarf multiplies Speed by 1.5, up to 499. It also locks Garchomp into
  Earthquake until it switches, so bring in something immune to Ground.

**Lesson:** when something moves before it should, work out why. The answer often tells you their item and their next move.

### 4.3 Just enough Speed

You're building a bulky **Rotom-Wash** for a **Match** against a **Roster** with **Tyranitar**. You want to move
before it even at its fastest. How many Speed EVs do you need?

- **None.** No. You'd have 208 Speed, and a Jolly Tyranitar reaches 243.
- **144.** Yes. That gives exactly 244, one point more, and leaves the rest for bulk.
- **252.** It works, but most of the extra 108 EVs buy nothing against this target.

**Lesson:** you know your opponent's **Roster** in a draft league, so you can invest exactly as much as you need.
This is the biggest advantage over playing on the ladder.

## Ideas for the next sets

1. **Entry hazards:** when to set them, when to remove them, and who needs Heavy-Duty Boots.
2. **Sacrificing a Pokémon:** letting a weakened one faint to bring another in safely.
3. **Set-up moves:** when it's safe to boost, and how to stop someone who already has.
4. **Win conditions:** which of your Pokémon can finish the game, and what has to go first.
5. **Priority moves:** finishing off faster Pokémon.
6. **Terastallizing:** using it to survive or to break through, and who to name as your **Tera Captains**.
7. **Status:** what burn, paralysis and poison each shut down.
8. **Reading their team:** guessing roles and items from the **Roster** before turn one.
