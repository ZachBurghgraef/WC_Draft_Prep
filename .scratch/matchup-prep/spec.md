Status: draft (design conversation with Zach under way, started 2026-12-22; nothing is built)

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

**Proposed, asked on the call 2026-12-22:** the page shows facts about the matchup and leaves the plan to
the **Coach**.

### What a Coach sees first

**Open.** No proposal yet.

### Hidden information

**Decided:** an opponent's real **Sets** are never shown before the **Match** ends (**Closed Team
Sheets**).

### Look and feel

**Decided:** the reference is the dark, dense, keyboard-friendly prep workspace of pokemondraftlab.com.
Style only, no copying.

## What the interface holds

### Prep sheet

**Decided** (`../league-platform-v1/spec.md`, stories 55 to 58, as changed by PR 16):

- The opponent's **Roster**.
- Speed tiers.
- Damage calcs prefilled from both **Rosters**.
- Which of the opponent's Pokémon threaten the **Coach's Roster** most.
- No **Sets**: neither likely ones, nor ones the opponent used in earlier **Matches**. Zach's reason for
  leaving out earlier ones is that every **Match** is unique, so a repeat is less likely than assumed.

### Strong Sets tab

**Decided** (PR 16). A separate tab, covering both **Rosters**, that shows:

- **Pins**: outcomes one Pokémon's **Set** forces and the other can't get around, such as a guaranteed
  knockout. Offensive only, so a wall is not a **Pin**.
- **STAB coverage**: how well each Pokémon's STAB types cover the other team.
- **Other moves**, after STAB: the single hardest-hitting move of each other type.

Nothing on the tab comes from the opponent's real **Sets**. The detailed rules, including how a **Pin** is
checked, belong to `.scratch/player-skill/spec.md` in
[PR 16](https://github.com/ZachBurghgraef/WC_Draft_Prep/pull/16) and are not repeated here.

## Tensions to settle

Places where the points above pull against each other. All **open**.

1. **Dense or welcoming?** The style reference is dense, and half the audience is new to Pokémon. Does
   everyone get the same page?
2. **Is a threat ranking a fact?** Story 58 asks for the Pokémon that threaten a **Roster** most. Ranking
   them is a judgment, so if the page only shows facts, what is the ranking based on, and does the page
   show why?
3. **What do calcs assume?** They are prefilled from both **Rosters**, but a **Roster** has no **Sets** and
   the prep sheet shows none. PR 16 proposes that the **Coach** enters a **Set** or picks one from the
   strong **Sets** tab.
4. **Is prep open during the Battle?** Story 53 puts the opponent's **Roster** beside the **Battle**, and
   `docs/PLAN.md` also mentions the prep sheet there. The **Live Calc** is hidden from both players as
   outside assistance, and prep calcs open mid-**Battle** could do the same job.

## Out of Scope

- Building the interface. That is M5.
- How **Pins**, coverage and 1v1s are calculated.

## Depends on

PR 16 is not merged. It holds the decisions on **Sets**, the strong **Sets** tab and the glossary entry for
**Pin**. Until it merges, `../league-platform-v1/spec.md` and `docs/PLAN.md` on `main` still say the prep
sheet shows likely **Sets**; PR 16 corrects both.
