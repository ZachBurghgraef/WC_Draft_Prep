Status: draft (Zach liked topics 1 to 7; 8 to 12 are new, for Zach to check)

# Learn: battling fundamentals

The first scenarios for the Learn section (`../site-structure/spec.md`), one for each topic (Zach, 2026-12-23).
Zach chose the first four topics, said the double switching scenario is the right level, and asked for the other
ideas to be written up too. Gen 9 6v6 singles, level 100.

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

## 8. Win conditions

A win condition is the Pokémon that can finish the game once the right obstacle is gone.

Your opponent has three left: **Corviknight** at 40%, and **Heatran** and **Gholdengo** at half health. Your
healthy **Garchomp** is faster than the last two, and its Earthquake knocks out both. It's facing Corviknight
now, with a healthy **Rotom-Wash** on your bench. What do you do?

- **Dragon Claw.** No. Corviknight resists it, and you'd be putting your winner at risk for little damage.
- **Swords Dance.** No. More power doesn't help Earthquake against a Pokémon that's immune to it.
- **Switch to Rotom-Wash.** Yes. Thunderbolt knocks out Corviknight from 40%, and then nothing stops Garchomp.

**Lesson:** find the Pokémon that wins the game, then ask what's in its way. Use the others to remove it.

## 9. Priority moves

Priority moves go before normal ones, whatever the Speed. If both players use one, the higher priority goes first.

Your **Dragonite** is at 20% health, facing a faster **Weavile** at 30%. You have Extreme Speed. What do you do?

- **Dragon Claw.** No. Weavile moves first, and Dragonite is four times weak to Ice.
- **Switch out.** No. Something else takes the hit, and you give up a knockout you already have.
- **Extreme Speed.** Yes. It knocks Weavile out first, even if Weavile uses Ice Shard. Extreme Speed has +2
  priority and Ice Shard has +1.

**Lesson:** a faster Pokémon on low health isn't safe from priority. Know which of theirs have it too.

## 10. Terastallizing

Terastallizing changes a Pokémon's type once per battle. In our league only your two **Tera Captains** can do it.

It's the last Pokémon on each side. Your healthy **Gholdengo**, a Tera Captain with Tera Flying, is facing a
faster **Garchomp** at 30%. You've seen its four moves: Earthquake, Dragon Claw, Swords Dance and Stealth Rock.
What do you do?

- **Make It Rain without Terastallizing.** No. It would win, but Garchomp's Earthquake knocks you out first.
- **Nasty Plot.** No. You don't need more power, and Earthquake still comes first.
- **Terastallize and use Make It Rain.** Yes. Flying is immune to Earthquake, and Dragon Claw does at most 57%.
  You survive either one and knock Garchomp out.

**Lesson:** Terastallize when it changes who wins the exchange. Living through a hit is often worth more than
extra damage.

## 11. Status

Each status shuts down something different. Burn halves the damage of physical attacks, paralysis halves
Speed, and bad poison wears down sturdy Pokémon.

Your healthy **Rotom-Wash** is facing a healthy **Garchomp** that relies on physical attacks. What do you do?

- **Thunder Wave.** No. Garchomp is part Ground, so it's immune.
- **Hydro Pump.** Not the best. It does 40 to 47%, and Garchomp still hits your team at full strength.
- **Will-O-Wisp.** Yes. Dragon Claw drops from about 33% to 16% on Rotom-Wash, and the burn follows Garchomp
  for the rest of the battle. It can miss, since it's 85% accurate.

**Lesson:** pick the status that takes away what that Pokémon is good at.

## 12. Reading their team

Your opponent's **Roster** tells you a lot before turn one.

They've brought **Pelipper**, **Barraskewda**, **Kingdra**, **Corviknight**, **Great Tusk** and **Clefable**.
Your fastest Pokémon is a **Choice Scarf Garchomp**. What should you plan for?

- **Nothing special, since Garchomp outruns them all.** No. That's only true without rain.
- **Great Tusk, because it's their strongest Pokémon.** Not first. It matters, but it isn't what ties the team together.
- **Rain.** Yes. Pelipper's Drizzle starts it, and Swift Swim doubles Speed for Barraskewda and Kingdra. In
  rain, Barraskewda passes even your Choice Scarf Garchomp. Expect Pelipper to hold Damp Rock, which makes
  rain last 8 turns instead of 5.

**Lesson:** look for Pokémon that only make sense together. They show you the plan, and often the items.
