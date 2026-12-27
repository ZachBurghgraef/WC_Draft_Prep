Status: agreed with Zach on 2026-12-23, except the points marked Proposed or Open. The main view is built, and the matchup
facts tab

# Matchup prep: design philosophy

Why the matchup prep interface looks and behaves the way it does, for milestone M5. Decisions are
added here as Zach makes them. Each point is one of:

- **Decided**: Zach said so, or it is in a merged spec.
- **Proposed**: a suggestion he hasn't confirmed. Don't build on it.
- **Open**: nobody has answered it yet.

## Who it is for

**Decided** (`../league-platform-v1/spec.md`, `docs/PLAN.md`):

- A **Coach** preparing for one **Match** against a known opponent.
- The site lowers the skill floor for two groups: Pokémon newcomers, and Showdown players new to
  drafting.
- A fixed **Roster** is much easier to prepare for than the ladder, and the site should make that
  advantage easy to use.

## Principles

### Facts or a plan

**Decided (Zach, 2026-12-22):** the facts of the matchup get their own tab. See
[Matchup facts tab](#matchup-facts-tab).

**Decided (Zach, 2026-12-23):** the whole interface only shows facts. It never suggests who to bring or how to
play the matchup. The **Coach** writes the plan, on the [notes tab](#notes-tab).

### What a Coach sees first

**Decided (Zach, 2026-12-23):** [speed tiers](#speed-tiers) come first on the main view, then the type gaps and
the support move grid. They hold both teams at once, and who can outspeed whom is easy to read even for a
newcomer. On the main view they are a ranked list, not the chart (changed later the same day).

### Hidden information

**Decided:** an opponent's real **Sets** are never shown before the **Match** ends (**Closed Team
Sheets**).

### Look and feel

**Decided:** the look follows the dark, dense, keyboard-friendly prep workspace of pokemondraftlab.com.

**Decided (Zach, 2026-12-23):** everyone gets the same dense page, and it explains itself. Hovering or tapping a
term, mark or number explains it in plain words. There is no separate simple view.

### Draft Lab as the model

**Decided (Zach, 2026-12-22):** Draft Lab is also the model for what the interface looks at and what it
introduces to players, because Zach thinks its design philosophy is great. This goes further than the
earlier "style only". Its code, text and artwork are still not copied.

**Decided, nothing carries over by default (Zach, 2026-12-22):** he would rather change some things about it.
Each piece of information is put to him, and is added to this doc only after he says yes.

**Decided (Zach, 2026-12-24):** three sections match Draft Lab's layout: the support moves on the main view, and the
type charts and base stats on the matchup facts tab. The code and the explaining text are still our own, and the
Pokémon pictures come from Showdown. The site keeps its own font and its yellow accent. The opponent is red across the
site, as in Draft Lab.

**Decided (Zach, 2026-12-24):** build for a desktop screen only for now. Phone layouts come later, and until then a wide
section may scroll sideways on a phone. Decisions below that mention phones wait for that.

**Decided, one change so far:** Draft Lab puts a lot of matchup information in one place. Some of that
moves to the matchup facts tab. **Open:** what else he would change.

## What the interface holds

### Whose Rosters it shows

**Decided (Zach, 2026-12-24):** the **Coach's** drafted **Roster** is fed into the prep sheet automatically.

**Proposed (built 2026-12-24):** a menu chooses the opponent, from every **Coach** with a finished **Roster**. The coach's
own **Pool** comes first. Until there is a **Schedule**, the sheet opens on the first of them. Sample teams show until
the coach's **Pool** has finished drafting. **Sets** are saved apart for each opponent.

### Prep sheet

**Decided** (`../league-platform-v1/spec.md`, stories 55 to 58, as changed by PR 16):

- The opponent's **Roster**.
- Speed tiers.
- Damage calcs prefilled from both **Rosters**.
- Which of the opponent's Pokémon threaten the **Coach's Roster** most, answered by the
  [Pins and STAB coverage](#pins-and-stab-coverage) rather than a list of its own.
- No **Sets**: neither likely ones, nor ones the opponent used in earlier **Matches**. Zach's reason for
  leaving out earlier ones is that every **Match** is unique, so a repeat is less likely than assumed.

### Main view

**Decided (Zach, 2026-12-22):** the support move grid from Draft Lab stays on the first screen, as Draft Lab
has it. For both **Rosters** side by side, it shows which Pokémon can learn each support move, grouped
by job: hazards and removal, status, pivoting, setup, stopping setup, screens, trapping, healing and
speed control.

**Decided (Zach, 2026-12-23):** for now the grid keeps Draft Lab's doubles-only moves, even though we play singles,
because doubles will be added at some point.

**Decided (Zach, 2026-12-23):** the main view is the short version. It shows compact charts, and the
[matchup facts tab](#matchup-facts-tab) shows every number behind them.

**Decided (Zach, 2026-12-22, changed 2026-12-23):** the defensive type charts for both **Rosters** are on the first
screen too, first planned in full and now compact. The full charts, which show how every Pokémon takes each
attacking type with the **Roster's** totals underneath, are on the matchup facts tab.

**Decided (Zach, 2026-12-23):** the compact type chart shows only each team's biggest gaps: the few types it handles
worst, such as three weak and none that resist.

**Decided (Zach, 2026-12-23):** the main view picks gaps in three ways and shows all of them for each team:

- The three largest gaps, where a gap is the number of Pokémon weak to a type minus the number that resist it or
  are immune.
- The three types that the most Pokémon are weak to, even if others on the team resist them.
- Every type that nobody on the team resists or is immune to.

**Proposed:** the first two share one small table with the counts, because they often name the same types, and the
third is a line under it. Only types that somebody is weak to count for the third.

**Decided (Zach, 2026-12-24, by matching Draft Lab):** abilities count. Each Pokémon takes each type with whichever
ability it could have that takes the type best, so Rotom-Wash is immune to Ground, and Heatran to Fire even though it
might have Flame Body instead. Hovering a number names the ability. The main view's type gaps use the same numbers.

**Decided (Zach, 2026-12-24):** the support moves look like Draft Lab's: your Pokémon's pictures on the left, the job in
the middle and the opponent's on the right, with a card for each hazard and status. A row can cover several moves or
abilities, and hovering a Pokémon says which it has. Learning goes by Scarlet and Violet only.

**Proposed (built 2026-12-24):** rows come from `apps/web/src/lib/prep/support-moves.ts`. Moves that Scarlet and Violet
lack aren't named, such as Aromatherapy. Four rows (priority, boosting, weakening and speed-lowering attacks) are worked
out from Showdown's data, so they can list more moves than Draft Lab does, such as Chilling Water. Moves that only heal
their user, such as Recover, are no longer listed, because Draft Lab doesn't list them.

**Open:** does Zach want Draft Lab's search box ("who has it") and its switch between small cards and one long table?
Neither is built.

**Decided (Zach, 2026-12-23):** apart from base Speed in the list below, base stats are not on the main view, only on
the matchup facts tab. This replaces his pick from the day before to have them in both places.

**Decided (Zach, 2026-12-23):** the main view lists speeds instead of showing the speed chart. Both **Rosters** are
ranked together in one list, fastest first. The type gaps and the support move grid stay. This replaces his pick
from earlier that day to have the same chart in both places. The [chart](#speed-tiers) stays on the matchup facts
tab.

**Decided (Zach, 2026-12-23):** the list shows one number for each Pokémon, its base Speed, and is ranked by it. Speeds
at 0, 252, 252+ and +1 stay on the chart.

**Decided (Zach, 2026-12-23), to start with:** the main view is the prep sheet above, on one screen. It holds the
base Speed list, the type gaps and the support move grid. The prep sheet's damage calcs are on the
[damage calc tab](#damage-calc-tab), and its threats are answered by the
[Pins and STAB coverage](#pins-and-stab-coverage) on the matchup facts tab.

### Matchup facts tab

**Decided (Zach, 2026-12-22):** a new tab holds the facts of the matchup, taking some of the information that
Draft Lab puts in its main view.

**Decided (Zach, 2026-12-22):** the tab has both type charts, base stats and [speed tiers](#speed-tiers).
This tab has the full version, with every number, and the main view repeats only a list of speeds and the biggest
type gaps (Zach, 2026-12-23).

**Decided (Zach, 2026-12-23):** the strong **Sets** tab from PR 16 is part of this tab, not a tab of its own.
[Pins and STAB coverage](#pins-and-stab-coverage) are facts of the matchup too.

**Decided (Zach, 2026-12-23):** nothing else goes on the tab. The full type charts, base stats, the speed chart, and
**Pins** and STAB coverage are its whole contents.

### Speed tiers

**Decided (Zach, 2026-12-22):** speed tiers look different from Draft Lab's. Each Pokémon gets a bar, like an
error bar, across the speeds it can reach, so a **Coach** can see where two Pokémon overlap. Each bar has
graduated marks at three levels:

- **0**: no Speed EVs.
- **252**: maximum Speed EVs.
- **252+**: maximum Speed EVs with a Speed-raising nature.

**Decided (Zach, 2026-12-22):** the same three levels are also marked at +1 Speed, in a different color: 0, 252 and
252+. The chart labels them "+1" and nothing else. A Choice Scarf gives the same speed, 1.5 times normal, so
the marks cover it too.

**Decided (Zach, 2026-12-22):** in the app, hovering draws a vertical line down the chart, so a **Coach** can
compare a speed against every other Pokémon.

**Decided (Zach, 2026-12-23):** the chart is on the matchup facts tab only. The [main view](#main-view) has a ranked
list of speeds in its place.

**Decided (Zach, 2026-12-23):** both **Rosters** share one chart, mixed together and sorted by 252+ speed, fastest
first, so any two Pokémon can be compared. Each team is marked.

**Decided (Zach, 2026-12-23):** the +1 marks are green and sit on the same line as the normal bar. The two ranges
overlap for slow Pokémon, and that is fine because the color tells them apart. There is no switch to show or
hide +1.

**Decided (Zach, 2026-12-23):** 0 and 252 assume a neutral nature, only 252+ has a Speed-raising one, and every
level uses 31 IVs. Trick Room speeds (a Speed-lowering nature and 0 IVs) are left out for now.

**Decided (Zach, 2026-12-23):** the vertical line follows the cursor freely and shows the speed under it, even where
no mark sits. It does not snap to marks. On a phone, the **Coach** drags it.

**Decided (Zach, 2026-12-23):** hovering is for comparing, and clicking assigns. Clicking one of the
**Coach's** own Pokémon at a speed opens a pop-up that offers to assign that speed to that Pokémon.

**Decided (Zach, 2026-12-23):** assigning a speed changes that Pokémon's **Set** in the
[team builder](#team-builder-tab). The chart also marks the speed the team builder currently gives each of the
**Coach's** Pokémon.

**Decided (Zach, 2026-12-23):** clicking an opponent's Pokémon does nothing. Their bars are only for comparing.

**Decided (Zach, 2026-12-23):** assigning a speed in the green +1 range assumes a Choice Scarf, so it also changes the
Pokémon's item to one. The pop-up doesn't ask whether it is a Scarf or a boost.

**Decided (Zach, 2026-12-23):** where a slow Pokémon's normal and green ranges overlap, the same speed can be reached
with or without a Choice Scarf. Clicking there asks which of the two the **Coach** means.

**Decided (Zach, 2026-12-23):** each Pokémon has its own boost menu at the right end of its row. The boost applies to
that Pokémon alone and at any investment, so a **Coach** can compare a boosted Pokémon with ones that aren't.

**Proposed:** the menu goes from none to +6, for both teams. Choosing a boost moves that Pokémon's whole row, green
range included, because a Scarf multiplies on top of a boost. Rows keep their unboosted order so they don't jump
around. The boost only affects the chart, and assigning a speed then finds the EVs that reach it with that boost.

**Proposed (built 2026-12-24):**

- Assigning uses the fewest Speed EVs that reach the speed, with a Speed-raising nature only when a neutral one
  can't get there.
- The pop-up has a box to type an exact speed, because a tap on a phone is only roughly right. A click within a few
  pixels of a mark means that mark.
- Assigning a speed without a Choice Scarf takes off the one the Pokémon holds, because it would change the speed.
- A line under the chart reads out the speeds of the Pokémon pointed at, in plain words.
- On a phone, each Pokémon's name and boost menu sit above its bar.

### Damage calc tab

**Decided (Zach, 2026-12-22):** mimic Draft Lab's approach. As seen on its site that day, it works like this:

- The calc has its own tab, with both **Rosters** down the sides in base Speed order.
- The **Coach** picks one Pokémon from each side and gives each a **Set**: their own or a saved one. Draft Lab also
  has a menu of published **Sets**, which we leave out (see below).
- Selecting a move shows its damage against every Pokémon on the other **Roster** at once, not only the one
  picked. "Best" shows the strongest of the four entered moves against each instead.
- A switch sets what the targets are assumed to run: maximum bulk, no bulk, enough Speed to beat the
  closest slower Pokémon with the rest in damage, or the **Coach's** saved builds.
- Everything about a **Set** can be edited, including EVs, nature, item, ability, boosts, status, Tera and
  current HP.

The bulk switch means no guess about the opponent's real **Set** is needed: a **Coach** can read the least and
the most damage a move does.

**Decided (Zach, 2026-12-23):** choosing one of the **Coach's** own Pokémon in the calc loads its **Set** from the
[team builder](#team-builder-tab) straight away. Changes made in the calc stay in the calc, so a **Coach** can
try things out. A "Save to builder" button writes them to the team builder.

**Proposed:** switching to another Pokémon without saving drops the changes, and coming back loads the team
builder's **Set** again.

**Decided (Zach, 2026-12-23):** the calc locks for both players while their **Battle** is on. The rest of the prep
stays open.

**Decided (Zach, 2026-12-23):** no Smogon **Sets**, now or later, so the calc has no menu of published **Sets**.

**Decided (Zach, 2026-12-23):** the calc has buttons that give a Pokémon max attack, max physical bulk or max special
bulk in one tap, for trying things out. The EV sliders stay: a button sets them, and the **Coach** can still move them afterwards.

**Proposed:** the buttons work on either team's Pokémon. Max attack is 252 EVs and a boosting nature in the attacking
stat the chosen move uses. Max physical bulk is 252 HP and 252 Defense EVs with a Defense-boosting nature. Max
special bulk is the same with Special Defense.

**Decided (Zach, 2026-12-23):** max attack also gives the Pokémon a Choice item. The buttons are toggles, and turning
one off puts back the item the Pokémon had before. Like every other change in the calc, what they set reaches the
team builder only through "Save to builder".

**Proposed:** the item is a Choice Band for a physical move and Choice Specs for a special one. Turning a button off
also puts back the EVs and nature from before.

**Decided (Zach, 2026-12-23):** max special bulk also gives the Pokémon an Assault Vest, and turning it off puts back
the item from before. Max physical bulk leaves the item alone, because an Assault Vest doesn't raise Defense.

**Proposed:** only one of the three can be on for a Pokémon, and turning one on turns the others off. A Pokémon holds
one item, and its EVs can't cover two of them.

### Pins and STAB coverage

**Decided** (PR 16, which planned it as a separate strong **Sets** tab; it is now part of the
[matchup facts tab](#matchup-facts-tab)). For both **Rosters**, it shows:

- **Pins**: outcomes one Pokémon's **Set** forces and the other can't get around, such as a guaranteed
  knockout. Offensive only, so a wall is not a **Pin**.
- **STAB coverage**: how well each Pokémon's STAB types cover the other team.
- **Other moves**, after STAB: the single hardest-hitting move of each other type.

**Decided (Zach, 2026-12-22):** this part does the job of Draft Lab's Threats tab. **Pins** and STAB coverage,
shown for both teams, say who is dangerous and why, so there is no separate threats list.

Nothing here comes from the opponent's real **Sets**. The detailed rules, including how a **Pin** is
checked, belong to `../player-skill/spec.md` and are not repeated here.

**Decided (Zach, 2026-12-24):**

- The **Coach** picks one Pokémon from either team, and the other team is stacked below it. Each row lists every attack
  that is a **Pin** there. The picked Pokémon's attacks that aren't a **Pin** on anyone are listed last.
- An attack that can miss comes with the next more accurate one of its type, here and in STAB coverage.
- Coverage moves that are super effective against something resisting the STAB types are yellow; normal damage isn't
  enough (Zach, 2026-12-25). Hovering over one shows pictures of what it
  answers; the pictures aren't on the move itself.
- Clicking a move opens a pop-up that adds it to that Pokémon's **Set** for the week.

**Proposed (built 2026-12-24):** "next more accurate" means the strongest attack of the type that misses less often. Only
the **Coach's** own Pokémon have a **Set** to add to. A full **Set** asks which move to replace. Only moves are added, not
the item or EVs behind a **Pin**. Until a **Season's** weeks are in the database, these **Sets** are saved in the browser,
so the opponent can't see them. The [team builder](#team-builder-tab) should start from them.

**Decided (Zach, 2026-12-24):** menus above both sections Terastallize a Pokémon, to show how it affects these matchups.

**Decided (Zach, 2026-12-24):** when several Pokémon on a team can Terastallize, they stack in a column, one column for
each team.

**Proposed (built 2026-12-24):** two rows for each team, for the default ruleset's two **Tera Captains**. Both can be
Terastallized at once here, because each matchup is one Pokémon against another. Any type can be picked, Stellar
included. Once a team has named its **Tera Captains**, the rows are the captains. Until then any Pokémon can be picked. Pins that
Tera adds or takes away are marked, and changed coverage counts say what they were.

**Decided (Zach, 2026-12-24):** Ogerpon's and Terapagos's form changes count. A masked Ogerpon always holds its mask, and
Ivy Cudgel has the mask's type. Terastallizing gives Ogerpon its +1 stat and replaces its ability. Terapagos fights in its
Terastal Form, where Tera Shell resists everything from full health, and in its Stellar Form once it Terastallizes. Both
can only pick their own Tera type.

**Decided (Zach, 2026-12-25):** STAB coverage ignores Terapagos's ability, so only its Normal type counts there. Tera
Shell still counts for **Pins**.

**Decided (Zach, 2026-12-26):** Terapagos's stats are always its Terastal Form's, such as base Speed 85, wherever the site
shows them. The type chart still leaves out Tera Shell and shows it as a plain Normal type.

**Decided (Zach, 2026-12-24):** a menu in the **Pins** section boosts first, by +1 or +2, to show whether a setup move such
as Swords Dance or Dragon Dance adds many **Pins**.

**Proposed (built 2026-12-24):** the boost covers both teams, and only raises a stat if the Pokémon has a move that raises
it. Those moves are named, with how many uses each takes, and can be added to the week's **Set**. At +1, a Pokémon that
only has Swords Dance still counts, because it gets at least that far. A boosted **Set** never holds a Choice item, which
would lock it into the setup move. New **Pins** are marked and counted. Boosts from abilities, such as Moxie or Contrary,
aren't counted.

**Decided (Zach, 2026-12-26):** when Tera takes away a **Pin** and the boost brings it back, its row says "Back at +1" and
the move leaves the "Lost to Tera" list.

### Notes tab

**Decided (Zach, 2026-12-22):** as on Draft Lab, one private, autosaved note per matchup, on a tab of its own, for
the week's game plan, threats and win conditions.

### Team builder tab

**Decided (Zach, 2026-12-22):** a tab, as on Draft Lab, where a **Coach** picks six Pokémon from their **Roster**,
edits their **Sets**, and imports or exports the team. Nothing scores the team.

**Decided against (Zach, 2026-12-22):** Draft Lab's Squad Builder, which scores builds against the opponent's
likely **Sets**.

**Decided (Zach, 2026-12-23):** the [damage calc](#damage-calc-tab) starts from the **Sets** built here, and changes them
only when the **Coach** clicks "Save to builder".

## Tensions

Places where the points above pulled against each other. All four are settled.

1. **Dense or welcoming?** Settled (Zach, 2026-12-23): one dense page for everyone, with plain-word
   explanations on hover or tap. See [Look and feel](#look-and-feel).
2. **Is a threat ranking a fact?** Settled (Zach, 2026-12-22): there is no separate threats list. The
   [matchup facts tab](#pins-and-stab-coverage) answers story 58 with **Pins** and STAB coverage.
3. **What do calcs assume?** Settled (Zach, 2026-12-22): as Draft Lab does it. See
   [Damage calc tab](#damage-calc-tab).
4. **Is prep open during the Battle?** Settled (Zach, 2026-12-23): yes, except the damage calc, which locks
   until the **Battle** ends. That matches the **Live Calc**, which is hidden from both players as outside
   assistance. The lock only covers this site, so a player could still use another calc.

## Out of Scope

- Building the interface. That is M5.
- How **Pins**, coverage and 1v1s are calculated.

## Depends on

`../player-skill/spec.md` (PR 16, merged 2026-12-23) holds the decisions on **Sets** and the rules for **Pins** and
STAB coverage. The glossary defines **Pin**.
