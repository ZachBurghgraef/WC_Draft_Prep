Status: draft (Zach liked topics 1 to 12; 13 to 20 are new, for Zach to check)

# Learn: battle strategy

The playable versions are in `apps/web/src/lib/learn/lessons/strategy.ts`. Change a lesson there too; its tests check
every outcome with Showdown's simulator.

One of the two groups of lessons in the Learn section (`../site-structure/spec.md`); the other is `items.md`.
Each topic gets one scenario (Zach, 2026-12-23).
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

Shown with the speed chart from the prep page instead of numbers (Zach, 2026-12-24). Each Pokémon has a bar for
how fast it can be. The chart marks where your Garchomp is, and where Zapdos is only once the turn has played.

Your **Garchomp** (base 102) is facing **Zapdos** (base 100), and whoever moves first wins. Your Garchomp has full
Speed EVs and an Adamant nature. Do you move first?

- **Yes, Garchomp has the higher base Speed.** No. The bars overlap, so what matters is where each Pokémon sits on
  its own bar.
- **No, Zapdos is always faster.** No. Many Zapdos give up some Speed for more power or bulk.
- **Yes, unless Zapdos went all in on Speed.** Yes. Only the right end of Zapdos's bar is past your Garchomp. If
  Zapdos holds a Choice Scarf, even its slowest version moves first.

**Lesson:** compare the bars, not just base Speed. Where they overlap, EVs and nature decide who moves first.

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

## Weather

Weather changes damage for everyone on the field, so it matters even if your team wasn't built around it
(Zach, 2026-12-23). It lasts 5 turns, or 8 if the setter holds the matching rock.

| Weather | Stronger | Weaker | Also |
| --- | --- | --- | --- |
| **Sun** | Fire moves do 1.5 times damage | Water moves do half | Solar Beam needs no charge turn. Hurricane and Thunder drop to 50% accuracy |
| **Rain** | Water moves do 1.5 times damage | Fire moves do half | Hurricane and Thunder can't miss. Solar Beam has half power |
| **Sand** | Rock types get 1.5 times Special Defense | Solar Beam has half power | Everyone but Rock, Ground and Steel types loses 1/16 of their health each turn |
| **Snow** | Ice types get 1.5 times Defense | Solar Beam has half power | Blizzard can't miss, and Aurora Veil works. Snow does no damage |

Moonlight, Synthesis and Morning Sun heal two thirds in sun, but only a quarter in the other three.

## 13. Sun

Your opponent's **Torkoal** set the sun, then left. Your **Clefable** is facing their **Corviknight**, which is
at half health. You have Moonblast, Flamethrower and Moonlight. What do you do?

- **Moonblast.** No. It gets Clefable's STAB, but Corviknight's Steel type resists it.
- **Moonlight.** Not now. It heals two thirds in sun, but you'd be passing up a knockout.
- **Flamethrower.** Yes. It normally does 35 to 42% to a Corviknight with full HP EVs. In sun it does 53 to 63%,
  which is enough.

**Lesson:** the sun is yours too. Check your Fire moves before you wait for it to end.

## 14. Rain

Your opponent's **Pelipper** made it rain. Your **Zapdos** is facing their **Great Tusk**. What do you do?

- **Thunderbolt.** No. Great Tusk is part Ground, so it's immune.
- **Heat Wave.** No. Rain cuts Fire damage in half, so it only does about 20 to 25%.
- **Hurricane.** Yes. It knocks out Great Tusk, and in rain it can't miss. Normally it's only 70% accurate.

**Lesson:** weather changes accuracy as well as damage. Rain turns your riskiest move into your safest.

## 15. Sand

Your opponent's **Tyranitar** is healthy and its sand is up. Your last Pokémon just fainted, so you get a free
switch. Who do you send in?

- **Rotom-Wash.** Not the best. Hydro Pump would normally do 76 to 91% to a Tyranitar with full HP EVs. Sand
  raises its Special Defense, so it only does 51 to 61%.
- **Dragonite.** No. It's weak to Rock, and sand damage breaks Multiscale after one turn.
- **Great Tusk.** Yes. Ground types take no sand damage, and Close Combat is physical, so sand doesn't weaken it.
  It's four times effective and knocks Tyranitar out.

**Lesson:** in sand, hit Rock types with physical moves and prefer Pokémon that sand doesn't hurt.

## 16. Snow

Your opponent's **Ninetales-Alola** set snow, then left. Your **Iron Valiant** is facing their **Kyurem**, an
attacker with no extra bulk, at 75% health. Your Iron Valiant is mostly a special attacker. Both of its moves
are super effective. Which do you use?

- **Close Combat.** No. It's normally your stronger move here, at 91 to 107%. Snow raises Kyurem's Defense, so it
  only does 60 to 72%.
- **Moonblast.** Yes. It's special, so snow doesn't affect it. It does 82 to 97%, which is enough.

**Lesson:** in snow, hit Ice types with special moves. It's the reverse of sand.

## Terrain

Terrain only affects **grounded** Pokémon. Flying types, Pokémon with Levitate and Air Balloon holders are not
grounded. It lasts 5 turns, or 8 if the setter holds Terrain Extender.

| Terrain | Stronger | Weaker | Also |
| --- | --- | --- | --- |
| **Electric** | Electric moves from grounded users do 1.3 times damage | | Grounded Pokémon can't fall asleep |
| **Grassy** | Grass moves from grounded users do 1.3 times damage | Earthquake and Bulldoze do half to grounded targets | Grounded Pokémon heal 1/16 each turn |
| **Psychic** | Psychic moves from grounded users do 1.3 times damage | | Priority moves can't hit grounded opponents |
| **Misty** | | Dragon moves do half to grounded targets | Grounded Pokémon can't get a status condition or be confused |

## 17. Electric Terrain

Your opponent's **Pincurchin** set Electric Terrain, then left. Their **Corviknight** is in at full health, and you
get a free switch. Who can knock it out in one hit?

- **Zapdos.** No. It's a Flying type, so it isn't grounded and gets no boost. Thunderbolt does 83 to 98%.
- **Rotom-Wash.** No. Levitate means it isn't grounded either. Thunderbolt does 73 to 86%.
- **Iron Hands.** Yes. It's grounded, so Wild Charge goes from 82 to 97% up to 107 to 126%. The terrain
  also sets off its Quark Drive, which raises that to 139 to 164%.

**Lesson:** being an Electric type isn't enough. The attacker has to be on the ground.

## 18. Grassy Terrain

Your opponent's **Rillaboom** set Grassy Terrain, then left. Your **Great Tusk** is facing a **Heatran** at full
health. What do you do?

- **Earthquake.** No. It normally knocks out Heatran easily, but the terrain halves it. A Heatran with full HP EVs
  survives at 82 to 97%.
- **Headlong Rush.** Yes. It's also a Ground move, but the terrain only weakens Earthquake, Bulldoze and Magnitude.

**Lesson:** Grassy Terrain weakens certain moves, not the whole Ground type. A second Ground move gets around it.

## 19. Psychic Terrain

Your opponent's **Indeedee** set Psychic Terrain, then left. Your healthy **Dragonite** has Multiscale and is
facing a faster **Iron Valiant** at 20%. What do you do?

- **Extreme Speed.** No. It would normally win on the spot, but the terrain blocks priority moves against
  grounded Pokémon.
- **Dragon Claw.** No. Iron Valiant is part Fairy, so it's immune.
- **Earthquake.** Yes. Iron Valiant moves first, but Moonblast only does about half through Multiscale. You survive
  and knock it out.

**Lesson:** Psychic Terrain takes away your safety net. Before relying on priority, check the terrain.

## 20. Misty Terrain

This is the status scenario again, with one change. Your **Rotom-Wash** is facing a **Garchomp** that relies on
physical attacks, and their **Weezing-Galar** has set Misty Terrain. What do you do?

- **Will-O-Wisp.** Not this time. Garchomp is grounded, so the terrain protects it from burns.
- **Stay in because Dragon Claw is halved.** No. That only protects grounded targets, and Rotom-Wash has Levitate.
- **Hydro Pump.** Yes. It does 40 to 47%, and the terrain doesn't affect it.

**Lesson:** the right move changes with the field. Misty Terrain protects their Pokémon from your status too.

## On hold

- **Forcing progress**, such as Future Sight from Galarian Slowking followed by Hoopa-Unbound. Zach wants to research
  it first (2026-12-23); see "Forcing progress against a team" in `docs/research-questions.md`.
