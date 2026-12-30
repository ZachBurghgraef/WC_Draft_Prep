Status: draft (direction from Zach, voice calls to 2026-12-22; open questions below are not settled)

# Player skill: a score from how a Coach plays

A plan, not a build ticket. Three labels keep its sources apart:

- **Decided**: Zach said it.
- **Suggested**: raised by the voice assistant on the call. Zach hasn't confirmed it. None are left in the
  skill score: Zach has accepted or rejected each one.
- **Proposed**: added while writing this plan, to make an idea concrete. Zach hasn't confirmed it.

> **Paused question: player skill in the recommender.** This plan is one possible way to measure
> **Coach** skill. It doesn't settle whether or how the recommender and its back-test should use it.
> See [Link to the recommender](#link-to-the-recommender).

## Problem Statement

Wins alone are a poor measure of a **Coach's** skill: a **Season** has few **Matches**, and a strong
**Roster** or good luck can win them. We want to judge skill from the choices made during
**Battles**.

## Solution

1. Give the state of a **Battle** a rough score at every turn, like a chess engine rating a board.
2. Use that score, along with bad habits seen in each **Battle**, to score each **Coach's** play.

## Game state

**Decided:** keep it a rough approximation in layman's terms for now. It has two scores.

### Score 1: total health

**Decided:** add up the health left across each **Team**. This is the general benchmark, used
instead of the number of Pokémon left.

**Proposed:** measure health as % of max HP, so a full **Team** of 6 is 600. Raw HP would make a
Blissey count for far more than a Weavile.

### Score 2: 1v1s won

**Decided:** count how many individual 1v1s each remaining Pokémon wins against the other side's
remaining Pokémon. A dominant Pokémon that is still alive counts in its **Coach's** favour.

**Decided, setup moves:** if a Pokémon is healthy and has a setup move, also check its 1v1s as if
it had clicked that move once.

- **Healthy** means it has enough health left to survive one hit from the Pokémon it is facing in
  that 1v1. It is checked per matchup, not as a fixed health percentage, so the same Pokémon can be
  healthy against one opponent and not another.
- The setup click costs a turn, so the 1v1 continues with the boost applied and that turn's damage
  already taken.

An example with made-up results, for one Pokémon that has a setup move:

| Facing | Survives one hit? | Wins as it stands? | Wins after one setup click? |
| --- | --- | --- | --- |
| Opponent A | Yes | Yes | Yes |
| Opponent B | Yes | No | Yes |
| Opponent C | No | No | Not checked |

It wins one 1v1 with no free turn and two with a free turn.

**Decided, status moves:** give status the same one-click check. If a Pokémon can survive a hit, replay
the 1v1 as if it had used one status move first, with that turn's damage already taken. This shows when
a Pokémon could win by paralyzing or burning first. Sleep is left out, because it flips almost
everything.

**Decided, two separate metrics:** keep two results for every matchup. They are never merged into one
"won either way" result.

| Metric | Who wins if |
| --- | --- |
| **No free turn** | both sides just attack |
| **With a free turn** | the Pokémon takes a hit and gets one setup or status move in first |

If the Pokémon can't survive a hit, its result with a free turn is the same as with no free turn. For
example, a Clefable that can't beat a Dragonite by just attacking, but can after landing Thunder Wave,
loses with no free turn and wins with one.

**Proposed, for the free-turn metric:**

- A Pokémon uses the free turn only when it helps, so it never loses a 1v1 there that it wins with no
  free turn.
- If both sides come out as winners, it is a toss-up.

**Proposed, for the status check:**

- Respect immunities, such as Electric types to paralysis and Fire types to burn, and skip targets that
  already have a status.
- Leave out the chance of full paralysis, because only what is guaranteed counts.
- If the status user moves first, that turn's damage already reflects the status, such as a burned
  target's weaker physical attack.

**Proposed, fainted Pokémon:** count a fainted Pokémon as losing to every Pokémon the other side has
left. If its matchups were dropped instead, the opponent would lose the 1v1s they were winning
against it, and letting a weak Pokémon faint could raise your own score.

**Decided, winning a 1v1:** a Pokémon wins if it knocks the other out first, using current health,
speed and each side's strongest move. This is the result with no free turn. The one-click checks
above give the result with one.

**Decided, damage rolls:** use the worst case for each side, not the average roll. A knockout counts
only if it is guaranteed: a hit with a 10% chance not to knock out in one is not a one-hit knockout.

**Decided, accuracy:** assume every move hits, until there is a stochastic version (see
[Later experiment](#later-experiment-stochastic-1v1s)).

**Proposed, crits:** ignore them too, because otherwise almost nothing is guaranteed.

**Proposed, applying the worst case:**

- Judge each Pokémon with its own lowest rolls against the opponent's highest rolls. It wins the 1v1
  only if it still wins that way. In a speed tie, assume it moves second.
- If neither Pokémon wins that way, the 1v1 is a **toss-up** and counts as a win for neither.
- The healthy check, the priority rule and switch-ins remaining follow the same rule. For example, a
  Pokémon is healthy only if it survives the opponent's highest roll.

**Proposed, how it is computed:** `@smogon/calc` gives the damage, covering stats, items, abilities,
weather and Tera. A small step on top plays the 1v1 out turn by turn: who moves first, who heals and
who drops first. It is not a full Showdown simulation, which would be more exact but slower to rerun
for every matchup on every turn.

**Proposed, priority moves:** move order goes by priority first, then speed. Each side uses its
strongest move, except that it uses a priority move when either:

- that move would finish the opponent, or
- it would otherwise be knocked out before acting.

Conditional cases need their own handling: Fake Out works only on the first turn out, Sucker Punch
needs the target to attack, and Psychic Terrain blocks priority against grounded targets.

**Proposed, items and recovery** (Zach asked how to handle them; the answer came from the voice
assistant):

- Items that raise, reduce or recover damage are part of the damage calculation.
- A Pokémon with a recovery move heals when that restores more than the opponent's hit takes away.
  If the opponent can never break through, the healing Pokémon wins the 1v1.

### Soft checks

A check is a Pokémon that can come in on a threat and beat it. A soft check can do that only a
limited number of times, or only while it is healthy enough.

**Decided:** measure how soft a check is with two proxies.

1. **Switch-ins remaining:** current health divided by the damage taken switching in. A Pokémon that
   can take only one hit is a soft check. For example, one at 70% that takes 40% each time has
   70 ÷ 40 = 1.75, so it survives one switch-in but not a second.
2. **How often it still wins:** rerun the 1v1 at a few health levels, or with the threat boosted, and
   count the wins.

### Recalculated every turn

**Decided:** recalculate the scores every turn from current health. Chip damage and hazards then wear
a check down until the threat counts as unchecked.

**Proposed:** a threat is unchecked when no Pokémon left on the other side can switch in, take the hit
and still win the 1v1.

### The Win Bar uses this score

**Decided:** the **Win Bar** v1 (`../auxiliary-v1/spec.md`, milestone M9) runs on this game state instead
of counting Pokémon remaining, so the two can't disagree about who is ahead. How the two scores become
a chance to win is part of open question 5.

## When each part runs, and which Sets it uses

Zach asked when these are calculated, and where the plan overlaps or conflicts with the spectator
plans (2026-12-22).

**Decided:** build one game-state calculation and use it twice.

- **Live,** it uses only what has been revealed plus likely **Sets**, and drives the **Win Bar**.
- **After the Match,** it uses the real **Sets** for the skill score and Pokémon stats, but still judges
  each decision on what the **Coach** could have known.

**Decided, who sees the exact information:** once a **Match** ends, stats based on real **Sets** are open
to everyone in the **League**, with no limit. So is the **Full Log**, with both **Coaches'** complete
**Sets**. Later opponents can learn a **Set** from them, and that is accepted.

**Decided, the prep sheet shows no Sets:** neither likely **Sets** from usage stats nor the **Sets** an
opponent used in earlier **Matches**. Zach's reason for leaving out earlier **Sets** is that every
**Match** is unique, so a repeat is less likely than we were assuming. The opponent's **Roster** and
speed tiers stay.

**Decided, the live view keeps likely Sets, and they come from OU,** because OU **Sets** are typically well
rounded and strong. This covers the live game state, the **Win Bar** and the **Live Calc**.

**Decided, a strong Sets tab that identifies pins:** draft prep shows strong **Sets** on the matchup facts
tab, covering the **Coach's Roster** and the opponent's. It was first planned as a tab of its own (changed by
Zach, 2026-12-23; see `../matchup-prep/spec.md`). The main prep sheet still shows no **Sets**.
The tab isn't a list of standard **Sets** or a ranking by 1v1s won. Its purpose is to find **Pins**, a
term Zach borrowed from chess: an unavoidable truth of the matchup, where one Pokémon running a certain
**Set** forces an outcome the other can't get around. See [Pins](#pins). **Closed Team Sheets** still
apply, so nothing on the tab comes from the opponent's real **Sets**.

**Proposed, where the live view's Sets come from:** build them from Smogon's monthly Gen 9 OU usage stats, saved as a
dated snapshot. Checked on 2026-12-22:

- **Usage stats** can be used. The [pkmn/smogon project](https://github.com/pkmn/smogon) describes its
  aggregated stats as public domain.
- **The Sets written in Smogon's analyses** need permission first. They are copyrighted by Smogon and its
  contributors, and the [`@smogon/sets` package](https://www.npmjs.com/package/@smogon/sets) says to ask
  Smogon before using them in an application.
- Usage stats list how common each move, item, ability, spread and Tera type is on its own, not which ones
  go together. Picking the top of each list can give a **Set** nobody runs, so the build step needs a
  check for that, such as no status moves with an Assault Vest.
- A Pokémon with no OU **Sets**, or too few OU games to trust, falls back to its own Smogon tier.

**Proposed:** without a **Set**, the speed tiers show each Pokémon's possible speed range, from slowest
to fastest. What the damage calcs assume is settled in question 20. The `/prep`
placeholder page and the planned M5 test still mention likely **Sets**, and change when M5 is built.

**Proposed, in more detail:**

| When | Used for | Sets it assumes |
| --- | --- | --- |
| Live, each turn | Spectators' view of the game state, and the **Win Bar** | Both sides: what has been revealed, plus likely **Sets** from OU |
| In the replay | The same numbers the spectators saw | Same as live |
| After the **Battle** | Value tracking and player stats | Both sides: real **Sets** from the **Full Log** |
| After the **Battle** | Skill score | Real **Sets** for what happened. For judging a decision: the **Coach's** own real **Sets**, and only what they could see of the opponent's |

Real **Sets** are never an input to the live version. A bar that moved because of a hidden item or move
would give it away, even if the **Set** itself was never shown. After-**Battle** numbers sit beside the
replay, labelled as using real **Sets**, because they can differ from what spectators saw.

### Pins

**Decided, Pins are offensive only.** A wall the other Pokémon can never break is not a **Pin**: that is
almost never really true, and it is much harder to define than a good offensive **Set**.

**Decided:** Zach's example is a Choice Band Hoopa-Unbound using Knock Off on a Galarian Slowking, which
can't survive it.

Checked on 2026-12-22 with `@smogon/calc` 0.12.0: an Adamant Hoopa-Unbound with full Attack investment,
against a Slowking at full health with the most physical bulk it can have (252 HP, 252 Defense, Impish).
Both moves are legal for Hoopa-Unbound in Gen 9.

| Slowking's item | Knock Off | Hyperspace Fury |
| --- | --- | --- |
| Assault Vest | 128 to 151%, always a knockout | 133 to 157%, always a knockout |
| None | 86 to 102%, a knockout 1 time in 8 | 133 to 157%, always a knockout |
| Colbur Berry (halves the hit) | 64 to 76%, survives | 66 to 78%, survives |

- The example holds whenever Slowking has an ordinary item. Knock Off does 1.5 times the damage to a
  target holding one, so with no item Slowking usually survives.
- Assault Vest itself makes no difference, because it only raises Special Defense.
- Besides a Colbur Berry, Slowking survives with a Focus Sash, by Terastallizing out of Psychic
  (Tera Water takes 64 to 76%, Tera Fairy 32 to 38%), or usually after one Defense boost.

**Proposed rules:**

- Search the legal **Sets** each Pokémon could run, on both **Rosters**, for ones that force an outcome.
  List each **Pin** with the **Set** that creates it.
- A knockout counts as a **Pin** only if the lowest damage roll still knocks out the target from full
  health with its bulkiest possible EVs and nature. That needs no guess about the opponent's **Set**.
- Show what breaks each **Pin**: the target's item (or having none), Tera, ability, or a boost. Tera counts
  only if that Pokémon is a **Tera Captain**.
- If a **Pin** depends on the target holding an item, say so, as with Knock Off above.

**Proposed (built 2026-12-24,** `apps/web/src/lib/prep/pins.ts`**):** the rules above, with these choices.

- Only guaranteed one-hit knockouts count, and who moves first isn't considered.
- Every attack that is a **Pin** is listed (Zach, 2026-12-24): the most accurate first, then the item easiest to spare
  (any item, then Life Orb, then a Choice item), then the one with the fewest ways out. Every move is assumed to hit,
  with its accuracy shown. One that can miss also shows the damage of the strongest more accurate attack of its type,
  whether or not that knocks out.
- The target has an ordinary item, 252 HP, 252 in the defense that the move hits, and a nature that raises it.
- The ways out checked are its other abilities, the berry that halves the type, Air Balloon, Assault Vest, Eviolite,
  no item, and one boost. A Focus Sash or Tera could save anything, so the page says that once. The
  Tera menus show what a certain Tera does. **Tera Captains** don't exist on the site yet.
- Moves that cost a turn, take the user down or only work in some situations are left out, as for coverage below. Weather
  and terrain, including those an ability would set, aren't counted.

With these rules a Life Orb is already enough for Zach's example, Hoopa-Unbound's Knock Off on Galarian Slowking (111 to
131%).

### STAB coverage

**Decided:** the strong **Sets** tab also looks at how well each Pokémon's STAB types cover the other
team. A Pokémon whose STAB types hit everything there for neutral or better is scary in general. Zach's
example is Hoopa-Unbound.

Checked on 2026-12-22 against the Gen 9 type chart in `@pkmn/dex`, before abilities: of 558 fully evolved
Pokémon, counting forms, 48 resist or are immune to both of Hoopa-Unbound's STAB types (Psychic and
Dark). They are nearly all of the Dark types, plus Steel/Fairy types such as Tinkaton. Against a
**Roster** with none of those, it hits everything for at least neutral.

**Decided, other moves come after STAB:** list the highest-damaging move of each other type the Pokémon
can learn, only one per type.

**Proposed:**

- Show coverage next to the **Pins**, not as a **Pin**, because it is a general threat and not a forced
  outcome.
- For each Pokémon, take the better of its STAB types against each opposing Pokémon. Count how many it
  hits for neutral or better and how many for super effective, name the ones that resist both, and flag
  a Pokémon that nothing resists.
- Include abilities that grant an immunity or resistance, such as Levitate. If only some of a Pokémon's
  abilities do, say which.
- Rank a move by its power times the attacking stat it uses, not by power alone, and order the list from
  strongest to weakest. Every move is assumed to hit, as in the 1v1s, so show its accuracy beside it.
- Leave out moves that cost a turn or are easily stopped, such as Hyper Beam, Phantom Force and Focus
  Punch. For Hoopa-Unbound the list then starts with Focus Blast (Fighting), Gunk Shot (Poison), Energy
  Ball (Grass) and Thunderbolt (Electric).
- Mark the moves that hit, for neutral or better, a Pokémon that resists both STAB types.

### Conflicts with the other specs

The fixes marked **decided** are already made in those specs. The others are **proposed**.

| Conflict | Where | Fix |
| --- | --- | --- |
| The **Live Calc** has no real **Sets**, but 1v1s need **Sets**. `PLAN.md` said it was filled in with "sets from the draft rosters", and a **Roster** has no **Sets**. | `docs/PLAN.md`, `../league-platform-v1/spec.md` | **Decided:** use revealed information plus likely **Sets** |
| The **Win Bar** counted Pokémon remaining and this plan counts 1v1s won, so the two could disagree about who is ahead. | `../auxiliary-v1/spec.md` | **Decided:** the **Win Bar** uses this game state |
| "What the **Coach** could see" is defined as the **Spectator View** plus usage stats. That leaves out the **Coach's** own **Sets**, which they know. | `../battle-analytics/spec.md` | Add the **Coach's** own real **Sets** to that definition |
| **Sets** are hidden only until that **Match** ends. Numbers based on real **Sets** could show later opponents what a **Coach** runs. | `../league-platform-v1/spec.md` | **Decided:** no limit. Exact stats and the **Full Log** are open to everyone once the **Match** ends |
| Per-Pokémon stats come in M6 and the **Win Bar** in M9, but the game state both would need is listed under "Later". | `docs/PLAN.md` | Ship simple stats in M6, build the game state with the **Win Bar** in M9, then add the numbers that need 1v1s, then the skill score |
| `@smogon/calc` is JavaScript, but the **Win Bar** tests and replay parsing are planned in Python. | `docs/testing.md`, ADR 0002 | **Decided (Zach, 2026-12-25):** write the game state once in TypeScript, and have the Python jobs call it |

One smaller effect: revealing a **Set** can move the live score with no change in health, because the
guess was wrong. The **Win Bar's** planned test, that losing HP or a Pokémon never raises a side's
estimate, should therefore hold the assumed **Sets** fixed.

### Which 1v1 metric each part uses

**Decided:** the metric with no free turn covers what is happening right now, and the one with a free
turn shows potential.

| Part of the plan | 1v1 metric | Status |
| --- | --- | --- |
| 1v1s flipped by a status | No free turn | **Decided** |
| Forced switches, trapped targets and 1v1s lost | No free turn | **Decided** |
| Unchecked threats | With a free turn | **Decided** |
| How valuable a Pokémon still is, for weighting switch-ins | With a free turn | **Decided** |
| Score 2 and the **Win Bar** | Both, weighted equally | **Decided** |
| The turn a survival Tera buys | No free turn | **Proposed**, so that paralyzing a sweeper earns credit when it lands |
| Tera's immediate effect | Both, weighted equally, same as Score 2 | **Decided** |

A check for an unchecked threat must survive the switch-in, and then the hit it takes during its free
turn.

**Decided: the Win Bar uses both metrics, weighted equally.** A matchup won only with a free turn counts
as half a win, and it becomes a full win once the status or boost lands. On the free-turn metric alone,
landing a Thunder Wave or a Swords Dance often wouldn't move the bar, because the win was already
counted.

**Live, a move counts only if spectators could expect it.** This follows from the live and
after-**Match** split. A status or setup move counts toward the free-turn metric only once it has been
revealed, or if it is part of the likely **Set**. If Clefable has Thunder Wave but it is neither, the
live bar shows no half win until the move is used. The after-**Match** version uses the real **Set**, so
it counts the move from the start.

## Skill score

**Decided:**

- Judge skill from how a **Coach** plays during **Battles**, with all the signals combined as
  factors.
- Judge each decision by whether it improved the game state. What counts is the change, not where the
  **Battle** ended, so the losing **Coach** isn't marked down just because their **Team** finished at
  zero health.
- Bad habits common among lower-skilled players are a possible first step, and should reduce the
  score significantly.
- **Attacking into an obvious immunity or resist is a bad habit,** unless the resisting or immune
  Pokémon switched in that same turn. Then the opponent made a good read.
- **Not bad habits in themselves:**
  - **Early Tera.** Only the **Tera Captains** can Terastallize, and using it early is often the
    plan, to cover a **Team's** weaknesses.
  - **Staying in on a clearly lost matchup.** Draft is very aggressive, and sacking a Pokémon is
    sometimes the play. The lost health still lowers the game state on that turn, like any other
    loss, but it isn't also penalized as a bad habit.
- **Rejected: judging a sack by the sequence that follows** instead of the turn it happens. A sack gets
  no special treatment and can lower the score on that turn, because a game-winning sack keeps earning
  points on the turns after it.
- **Rejected: credit for keeping a sweeper healthy,** or for protecting a win condition. Which Pokémon
  is the sweeper is subjective, and the definition becomes circular once its checks start dropping.
- **Rejected: credit for scouting.** What each **Coach** reveals is [logged instead](#information-revealed).

- **Rejected: waiting for many Battles before a habit counts.** One **Battle's** bad habits hurt the score
  right away. How much they move it is set [below](#carrying-the-score-across-battles).

### Carrying the score across Battles

**Decided:** every **Battle** counts right away. After a **Coach** has played a few, their score gets harder
to move, but never impossible to move. Zach named a Kalman filter as the way to do this.

**Proposed:**

- A new **Coach** starts at the **League** average with high uncertainty, so the first **Battles** move the
  score a lot.
- Each **Battle's** score is one noisy measurement of the **Coach's** skill.
- A little uncertainty is added back between **Battles**. This is what keeps the score movable. Without
  it, every new **Battle** would count for less and less, down to almost nothing.

```text
before each Battle:  uncertainty = uncertainty + drift
weight               = uncertainty / (uncertainty + noise)
new score            = old score + weight × (Battle score − old score)
new uncertainty      = (1 − weight) × uncertainty
```

`noise` is how much one **Battle's** score varies by chance, and `drift` is how much skill can change
between **Battles**. With made-up settings (starting uncertainty 1, noise 1, drift 0.05 from the second
**Battle** on):

| Battle | Share of the gap the score moves | With no drift |
| --- | --- | --- |
| 1st | 50% | 50% |
| 5th | 23% | 17% |
| 10th | 20% | 9% |
| 30th | 20% | 3% |

### First signal: bad switch-ins

**Decided:**

- Record the damage a Pokémon takes on the turn it switches in. Compare it with what the others on
  its **Team** would have taken from the same attack. Each **Battle's** switches count
  right away, and the filter above evens out single bad turns.
- Weight that health by how many good matchups the Pokémon has. Switching in a Pokémon that takes
  more damage but has worse matchups is close to a sack for the good of the **Team**, if not exactly
  one, so it should cost little.
- Of the four blunders discussed, this is the only one with a clear signal. Wasted status moves,
  ignoring hazards and misjudged speed are set aside. Removing hazards still earns credit, as below.

**Proposed formula** (Zach described the idea, not the exact maths):

```text
weighted loss  = health lost (% of max HP) × (1 + k × share of 1v1s won)
switch-in cost = weighted loss of the Pokémon sent in
                 − lowest weighted loss among the others that could have come in
```

The share of 1v1s won comes from Score 2, taken just before the switch. `k` sets how much matchups
matter. Health lost can't exceed the health the Pokémon had left. With `k = 1` and made-up numbers:

| Could switch in | Health lost | 1v1s won | Weighted loss |
| --- | --- | --- | --- |
| Pokémon A | 50% | 1 of 5 | 50 × 1.2 = 60 |
| Pokémon B | 40% | 4 of 5 | 40 × 1.8 = 72 |

Sending in A costs nothing here, although it takes more damage, because B is worth protecting.

**Link to good switches** (`../battle-analytics/spec.md`): that metric compares the Pokémon that came
in with the one that left. This one compares it with the others that could have come in. Proposed:
share the same damage calcs, and count only turns where the opponent used a damaging move, as good
switches already do.

### Good play: hazard removal

**Decided:** removing entry hazards with Defog or Rapid Spin raises the skill score. Leaving hazards
up is still not penalised.

**Proposed:**

- Size the credit by the hazard damage it saves the **Coach's** remaining Pokémon. As a simple
  estimate, count one more switch-in for each of them, allowing for typing, items and abilities.
  Clearing late, with little left to protect, then earns little.
- Defog clears hazards from both sides, so subtract the damage the **Coach's** own hazards would have
  done to the opponent's remaining Pokémon, estimated the same way. Rapid Spin clears only the user's
  side, so nothing is subtracted.
- Treat the other removal moves the same way. Mortal Spin clears only the user's side. Tidy Up clears
  both, so the subtraction applies.

### Tera score

**Decided:** one score covers how a **Coach** used their Tera.

```text
Tera score = event + later differences
```

- **Event:** the immediate effect of the type change. Flipping 1v1s in the **Coach's** favour raises it.
  It weighs both 1v1 metrics equally, like the **Win Bar**: a flip in only one of them earns half credit,
  and a flip in both earns full credit.
- **Later differences:** every later difference the Tera makes, good or bad. That includes a hole it
  opens for a setup sweeper, so a Tera that looks great at first can still score badly.
- **No fixed cost.** A **Coach** has two **Tera Captains**, but one usually benefits far more and gets the
  Tera about nine times out of ten. The skill is in when it is used and what it leads to, not in which
  Pokémon uses it.
- **One extra penalty, for a wasted survival Tera.** A survival Tera lets a Pokémon live through a hit it
  would otherwise have fainted to, while it still loses the 1v1. Multiply it by the value of what the
  **Coach** did on that turn. A low-value turn lowers the score heavily. A high-value one raises it
  heavily, such as paralyzing a sweeper that nothing else could have checked.
- **No other penalty.** Any other Tera that never pays off scores about zero, early or late.

**Proposed, how to measure it:**

- **Event:** compare the Pokémon's 1v1s just before and just after, against all the opponent's remaining
  Pokémon. Credit each loss or toss-up that becomes a win, and subtract each win that becomes a loss.
- **Later differences:** score each later interaction involving that Pokémon with and without the Tera,
  keeping both **Coaches'** moves the same.
- **Holes:** on each later turn, compare the opponent's unchecked threats with and without the Tera,
  across the whole **Team**. This catches harm that falls on teammates.
- **Survival turn value:** the improvement in the game state from that turn's action, minus a cut-off for
  what makes the Tera worth it. The improvement counts 1v1s flipped and threats that go from unchecked
  to checked. This replaces the later difference for that turn.
- Tune the point sizes, the cut-off and the penalty later on recorded **Battles**.

Made-up numbers, with 1 point per 1v1 flipped on both metrics:

| Tera | Event | Later | Score |
| --- | --- | --- | --- |
| Flips three 1v1s at once, then wins them | 3 | 0, already counted | +3 |
| Flips nothing at first, then enables three 1v1s | 0 | 3 | +3 |
| Flips three 1v1s at once, but leaves a setup sweeper unchecked | 3 | −4 | −1 |
| Never makes a difference | 0 | 0 | 0 |
| Survives a hit, then paralyzes an unchecked sweeper | 0 | high turn value | Heavily positive |
| Survives a hit, then wastes the turn | 0 | penalty | Heavily negative |

**Proposed, to keep the sum fair:**

- **Count each benefit or harm once.** If the event already credited a 1v1, winning it later adds
  nothing, and neither does the damage saved while winning it. A hole counts when it opens, not again
  every turn.
- **Surviving earns nothing by itself.** Otherwise the health kept by living through the hit would hide
  a wasted turn.
- **Status flips use the metric with no free turn,** as in
  [the table above](#which-1v1-metric-each-part-uses). Otherwise paralyzing the sweeper would earn
  nothing.

### Things that could mislead it

- **Roster strength.** A dominant Pokémon left alive may show a good **Draft**, not good play. A
  **Coach** also needs a Pokémon that can remove hazards to earn that credit.
  Looking at how the game state changes, as decided above, helps but may not remove this.
- **Luck.** Critical hits, misses and damage rolls move the game state without either **Coach**
  choosing better.
- **The opponent.** Both **Coaches** choose at once, so one turn's change belongs to both choices.

## Value tracking

**Decided:**

- Track and show what each Pokémon contributed to a **Match**, including things that KOs and damage
  dealt don't show.
- **There is no value score.** Value stays an abstract idea. Each contribution is shown as its own
  number, and they are never combined.
- **Rankings on Results (Zach, 2026-12-26):** best defense uses damage absorbed on switching in and healing.
  A hit survived only because of an item, such as Focus Sash, counts for less (Zach, 2026-12-30; **proposed:** half).
  Best support opens on the average of a Pokémon's places in its numbers, and **Coaches** can sort by any
  one of them. **Proposed:** best defense opens the same way. Moves like Iron Defense count toward defense when they change the 1v1 against the Pokémon
  currently in front. Setup moves like Swords Dance count toward neither.

| What the Pokémon did | Numbers shown |
| --- | --- |
| Paralyzed a target, for example with Thunder Wave | 1v1s flipped once the target's speed is cut |
| | Turns the target lost to full paralysis, shown separately because they are partly luck |
| Set entry hazards | Damage those hazards go on to deal |
| Burned a target | 1v1s flipped once the target is burned |
| | Damage the burn deals over time |
| | Damage the burn cuts from the target's attacks |
| Poisoned a target, including with Toxic | 1v1s flipped once the target is poisoned |
| | Damage the poison deals over time |
| Put a target to sleep, or froze it | Turns the target skipped, and no 1v1s flipped |
| Switched in for another Pokémon | Damage saved: how much less it took than the Pokémon it replaced would have |
| | Damage it absorbed on switching in |
| Won the 1v1 against the Pokémon in front of it | Forced switches: times it pressured the opponent, who had to switch out or sack that Pokémon |
| Trapped a target | Turns the trap lasted, and whether the target was losing its 1v1 |
| | Payoff: boosts the trapper's side gained, damage dealt to the target, and whether it was knocked out |
| Stalled out a move's PP | Moves run out of PP, credited by looking back through the **Battle** |
| Used a setup move while the opponent used Protect | Boosts on a Protect: how many times it did this |
| Used a setup move while the opponent switched | Boosts on a switch: how many times it did this |
| Healed | Health restored |
| Knocked out a target | Knockouts |

Every status is logged once for each time it is inflicted, and credited to the Pokémon that inflicted
it. Sleep doesn't count 1v1s flipped because a sleeping Pokémon does nothing, so it would flip all of
them. Freeze works the same way. Turns slept from a Pokémon's own Rest are logged separately, so no
opponent gets credit for them.

Each trap is logged on its own. A trap matters most when the target is losing its 1v1, because that is
when it would have wanted to switch, and it can give the other side a free turn to set up. Trapping
abilities such as Shadow Tag are logged apart from moves such as Mean Look, to show which one earned
the value.

PP stalling can stop a sweep by taking away the sweeper's options. Dragonite's Extreme Speed, for
example, has only 8 uses. When a move runs out, look back through the **Battle** and credit the
Pokémon that stalled it out. Split the credit by how much of the move's PP each one used up: a Pokémon
that took 6 of the 8 Extreme Speeds gets 75%, and one that took 2 gets 25%.

Boosting on a Protect or on a switch is worth noting because either one gives the other side a free turn
to set up. Both are logged, not scored, and credited to the Pokémon that boosted. They are two separate
numbers for now, and may be combined later.

Forced switches are one number per Pokémon. They show **speed control**: which Pokémon make good
cleaners because they are fast or have priority moves. Knockouts stay a separate number.

Damage saved is the good switches metric already defined in `../battle-analytics/spec.md`, shown here
for the Pokémon that came in. That spec's open question about which of the opponent's moves is the
baseline applies here too.

**Proposed:**

- **Counting flips:** rerun the target's 1v1s against the other side's remaining Pokémon with and
  without the status, at the moment it lands. Also show flips in the target's favour, for example
  when it has Guts.
- **Counting forced switches:** count each face-off once, not once per turn.
- **Pressure from speed:** beside forced switches, show how many depended on moving first, through
  speed or priority. These are the 1v1s it would not have won if the opponent had moved first. This
  separates speed control from Pokémon that win by bulk.
- **Boosts on a free turn:** for Protect, count similar moves too, such as Detect and Baneful Bunker. For
  both numbers, show which 1v1s the boost flipped.
- **Extra PP loss:** PP lost to Pressure or moves such as Spite counts toward the share of the Pokémon
  that caused it.
- **What the PP stall changed:** show the 1v1s that flip once the move is gone. The 1v1 rule therefore
  leaves out moves with no PP left.
- **Where PP comes from:** the battle log doesn't state it (checked on Showdown 0.11.11). It shows
  each move used and the PP that Spite removes, while exact PP is only in the private data sent to
  each player. For our own **Battles**, replay the input log to get exact PP. For public replays,
  count it from the moves used, which is an estimate.
- **In the 1v1s themselves:** count paralysis's speed cut, but not the chance of full paralysis,
  because it isn't guaranteed. Count both of a burn's effects, weaker attacks and damage each turn,
  because they are.
- **Not part of the skill score:** these numbers describe the Pokémon, not the **Coach's** choices.

**Overlap:** milestone M6 already plans per-Pokémon stats (KOs, damage, switches, reveals), so value
tracking would extend those. Knockouts are in both. `../battle-analytics/spec.md` reports
good switches per **Coach**; this shows the same numbers per Pokémon.

## Player stats per Match

**Decided:** log these for each **Coach** in every **Match**. They are kept apart from the
per-Pokémon numbers above, and **none of them count toward the skill score**, because a good amount of
luck is involved.

| Stat | What it counts |
| --- | --- |
| Kills | Every kill in the **Match**, as its own count, separate from each Pokémon's knockouts |
| Deaths | The **Coach's** own Pokémon that fainted |
| 1v1s lost | 1v1 matchups the **Coach** lost |

Kills include every opposing Pokémon that faints, also from hazards or status, so the total can be
higher than the **Coach's** Pokémon's knockouts added up. One **Coach's** kills equal the other's
deaths, and kills minus deaths is the **Differential** already used in the standings.

**Proposed:** 1v1s lost goes up each time the **Coach's** active Pokémon faces one it loses to
under the 1v1 rule above. Counted once per face-off, it equals the opponent's forced switches added
up.

### Information revealed

**Decided:** log what each **Coach** revealed during a **Match**, but don't score it. Scouting, such as
using Protect to see which move a Choice-locked Pokémon picked, earns no skill credit. It can be safe and
skillful, and can tell a couple of **Sets** apart, but it can also give the opponent a free turn for a
surprise boosting **Set**. So it doesn't clearly show skill either way.

**Proposed:** log each move, item, ability and Tera type with the turn it was first revealed. Take it from
the **Spectator View**, so it holds only what was really shown. The live game state and "what the
**Coach** could have known" both need this record, so build it once and share it. M6 already plans to
count reveals, and can use it too.

## Tera summary per Match

**Decided:** after each **Match**, show these numbers for each **Coach's** Tera. Show the metrics only,
with no written explanation or interpretation.

| Metric | What it shows |
| --- | --- |
| Turn used | The turn the Pokémon Terastallized |
| 1v1s flipped right away | 1v1s that changed the moment it was used |
| 1v1s and knockouts enabled later | Those the Tera made possible on later turns |
| Damage saved | How much less damage the Pokémon took because of the Tera |
| Turns until it paid off | How long the Tera took to make a difference |

The later numbers mean following the Pokémon for the rest of the **Match**. Each turn it is in, compare
its 1v1 and the damage it takes with and without the Tera.

**Proposed:**

- A Tera pays off on the first turn it flips a 1v1, enables a knockout or saves damage. If that never
  happens, show "never" rather than a number.
- Damage saved is a net number, so extra damage taken because of the new type counts against it.
- Show the same numbers added up over a **Season**.

## Link to the recommender

Good **Coaches** may both draft well and win, so a recommender score can look right because it
tracks the **Coach**, not the **Roster**. A skill score from play could help separate the two in our
own **League's** results. Two limits:

- It needs recorded **Battles**. Public Showdown replays carry only the **Spectator View**, so any
  score from them would be rougher.
- If the skill score still partly measures **Roster** strength, correcting for it would hide the
  effect the back-test is looking for.

## Order of work

**Proposed.** It needs recorded **Battles** (M3) and replay parsing (M6). See
[When each part runs](#when-each-part-runs-and-which-sets-it-uses) for how it fits M6 and M9.

1. Settle open questions 1 to 3 and 11, then build the game state as one function: **Battle** state in, two
   scores per side out.
2. Run it on recorded **Battles** and check with Zach whether the swings match what he sees.
3. Measure bad switch-ins per **Coach** and check that flagged switches really were mistakes.
4. Only then combine the signals into a score for each **Battle**, and carry it across **Battles** with
   the filter.

## Testing Decisions

**Proposed,** at the game-state function:

- Two identical sides score the same.
- Losing HP or a Pokémon never improves a side's position in simple cases (no low-HP effects such
  as Reversal).
- A Pokémon that can't survive one hit from an opponent gets no setup check against it, but still
  gets one against an opponent whose hit it survives.
- A Pokémon that wins only after one boost or status move loses with no free turn and wins with one.
- A Pokémon that can't survive a hit gets the same result on both metrics.
- Landing a status is credited with the 1v1s it flips, even if it already won them with a free turn.
- A matchup won only with a free turn counts as half a win in the **Win Bar**, and as a full win once the
  status or boost lands.
- Live, a status or setup move that is neither revealed nor in the likely **Set** never changes the
  **Win Bar**.
- The status check never applies a status the target is immune to, and never applies sleep.
- Hazard damage is credited to the Pokémon that set the hazards, even after it faints.
- A knockout that depends on the damage roll never counts as a win.
- Losing health never gives a check more switch-ins remaining.
- A check worn down by chip damage stops counting as one, and its threat becomes unchecked if
  nothing else can answer it.
- For the same health lost, a Pokémon with fewer good matchups never costs more to switch in.
- Early Tera alone never lowers the skill score. A Tera lowers it only through harm it causes or a
  wasted survival turn.
- Attacking into an immunity or resist counts as a bad habit when that Pokémon was already in, and never
  when it switched in that turn.
- One **Battle** with bad habits lowers a **Coach's** score right away.
- The same **Battle** score moves a new **Coach's** score more than an experienced one's, and always moves
  both if it differs from their current score.
- A sack is scored on its own turn like any other loss, and is never also counted as a bad habit. The
  gains it sets up are credited on the turns when they happen.
- A Tera that opens a hole for a setup sweeper loses points, even if a teammate takes the damage.
- A 1v1 credited when the type changes is never credited again later.
- A Tera that only matters several turns later is shown as paying off on that turn, not as wasted.
- A survival Tera followed by a turn that achieves nothing lowers the score. One that lets the Pokémon
  paralyze an otherwise unchecked sweeper raises it.
- Clearing the same hazards never earns more with fewer Pokémon left to protect.
- Defog earns less than Rapid Spin when it also clears the **Coach's** own useful hazards.
- A Tera that flips a 1v1 on only one of the two metrics earns half the credit of one that flips it on both.
- A Tera that never makes a difference scores zero, unless it was a survival Tera.
- Changing a hidden part of a real **Set** never changes the live game state.

## Later experiment: stochastic 1v1s

Replace the worst-case rule with probabilities: hit chance, crits and damage rolls each get their real
odds, so a 1v1 gives a chance to win instead of win, lose or toss-up. Zach raised building something
stochastic later; this outline is **proposed**. Compare it with the worst-case version before
switching.

## Out of Scope

- Building any of this now.
- A trained win-probability model, or simulating other choices. Both are later work in
  `docs/PLAN.md`.
- Drafting skill. This covers play in **Battles** only.

## Open Questions

Also tracked in `docs/research-questions.md`.

1. **How do 1v1s handle the special cases?** Confirm the proposed rules for priority moves, items and
   recovery. Status needs a rule beyond the proposed ones for paralysis and burns, such as what a
   sleeping Pokémon does in a 1v1. Is a stalemate, where neither side can break through, also a
   toss-up?
2. **Are crits ignored, and do toss-ups count for neither side?** Both are proposed above and need
   Zach's confirmation.
3. **How are the two 1v1 metrics used?** It is settled that they stay separate, that the **Win Bar**
   and a Tera's immediate effect weigh both equally, and
   [which metric most parts use](#which-1v1-metric-each-part-uses). Confirm the row there for the turn a
   survival Tera buys, and that a free-turn matchup both sides win is a toss-up.
4. **Settled: real Sets or visible information?** Live uses revealed information plus likely **Sets**.
   After the **Match** uses real **Sets**, with decisions judged on what the **Coach** could have known.
   See [When each part runs](#when-each-part-runs-and-which-sets-it-uses). Still open: which likely **Set**
   to assume when several fit what has been revealed.
5. **How do the two game-state scores combine?** Fixed weights, weights that change as Pokémon
   faint, or two separate numbers?
6. **Settled: should the Win Bar use this game state?** Yes, in place of HP and Pokémon remaining.
7. **Which other habits count, good or bad,** and how much is each worth? How many
   **Battles** are enough to trust the result is part of question 23.
8. **How are Roster strength, luck and the opponent's choices separated from skill?**
9. **Who sees a Coach's skill score:** only them, **Admins**, or the whole **League**?
10. **How are bad switch-ins weighted?** Is the proposed formula right, and how big is `k`? Should
    staying in count as one of the options, and how are pivot moves such as U-turn handled?
    Which damage roll is used for the Pokémon that stayed out, given that the one sent in took a real
    roll?
11. **How do soft checks feed into the scores?** Which health levels and boosts are tested, and does a
    soft check count as part of a 1v1 win or stay a separate number?
12. **Which contributions are tracked, and how?** What else belongs in the table? Should pressure
    from speed be shown, as proposed?
    Does healing include a teammate's, such as Wish, and passive recovery from items? Does a flip
    have to end in a win, or is turning a loss into a toss-up enough? When hazard damage sets up
    another Pokémon's KO, how is that shown? Is a switch forced if the opponent couldn't have known
    they were losing the 1v1, or was switching out anyway with a move such as U-turn? Do moves that
    trap and deal damage, such as Whirlpool, count as traps?
13. **How are 1v1s lost counted?** Confirm the proposed rule.
14. **How is PP stalling credited?** The split is decided. Confirm that Pressure and Spite count
    toward it, and that 1v1s flipped are shown. Does a move that
    ran out only because its user kept clicking it count as stalled?
15. **How is hazard removal sized?** Is one more switch-in per remaining Pokémon a fair estimate? How
    do Toxic Spikes and Sticky Web count, since they do no direct damage? Does it matter that Defog
    also clears the target side's screens?
16. **How is a Tera flip counted?** Is each flip worth the same, or does the active matchup count for
    more? Does turning a loss into a toss-up earn anything? It is settled that later payoff counts, and
    that a Tera that never pays off has no penalty unless it was a wasted survival Tera.
17. **Settled: who sees numbers based on real Sets after a Match?** Everyone in the **League**, as soon as
    the **Match** ends, and the **Full Log** opens then too. The prep sheet
    shows no **Sets** at all, likely or real.
18. **How is a survival Tera's turn valued?** Is improvement in the game state the right measure, and
    where is the cut-off? If the action misses or its effect fails by luck, is the turn judged on what
    happened or on what the **Coach** could expect?
19. **How big are the parts of the Tera score?** One score is settled. How much does leaving a threat
    unchecked weigh against a 1v1 gained? Does a 1v1 the event flipped keep its credit if the two Pokémon
    never meet? Proposed: yes, because the choice was good when it was made. Does never using Tera cost
    anything? Proposed: no.
20. **What do the prep sheet's damage calcs and threat list assume** about an opponent's Pokémon, now
    that it shows no likely **Sets**? Settled (Zach, 2026-12-22 and 2026-12-23): the calc shows damage
    against maximum bulk and no bulk, and the **Coach** can edit any **Set**. There is no threat list,
    because **Pins** and STAB coverage do its job. See `../matchup-prep/spec.md`.
21. **What counts as a Pin?** It is settled that the strong **Sets** tab exists to find them, and that they
    are offensive only, so walls don't count. Do they go beyond one-hit knockouts, for example always
    moving first and knocking out in two hits? How rare or easy to break can one be before it is left
    off? For [STAB coverage](#stab-coverage), is the proposed
    way of picking each type's strongest move right?
22. **Is the usage-stats source good enough,** or should we ask Smogon for permission to use the **Sets**
    in its analyses? How many OU games does a Pokémon need before we trust its OU **Set**?
23. **How are the filter's noise and drift set** with so few **Matches** in a **Season**? How uncertain does a
    new **Coach** start, does the score carry over between **Seasons**, and should the uncertainty be shown
    beside the score?
