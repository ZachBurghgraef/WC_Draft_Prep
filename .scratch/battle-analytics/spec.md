Status: draft (direction from Zach, voice call 2026-12-20; more detail to come)

# Battle analytics: per-Coach metrics

## Problem Statement

League-wide numbers aren't very interesting. What helps a **Coach** improve is how they, and
each opponent, actually play: their decisions in **Battles**, not just results.

## Solution

Focus analytics on per-**Coach** battle metrics, with league-wide stats as a low priority. Start
with simple counts and build toward more complex decision metrics that use Smogon's damage
calc (`@smogon/calc`) on each turn of a recorded **Battle**.

Analytics, like the replay viewer, cover only battle decisions and battle outcomes. Drafting
strategy and **Synergy** belong to the recommender (`../recommender/spec.md`) and are never shown
here.

## Implementation Decisions

- **Per-Coach first.** Every metric is computed per **Coach**, per **Battle** and over a
  **Season**. League-wide aggregates come later, if at all.
- **Many metrics, added over time.** Each metric is a function over a parsed **Battle** (turns from
  the **Full Log** and **Spectator View**) that returns a value per **Coach**.
- **First complex metric: good switches (damage saved).**
  - On a turn where the opponent threatens a KO or heavy damage on the **Coach's** active
    Pokémon, as computed with the damage calc, and the **Coach** switches out:
  - **Damage saved** = the damage the threatening move would have done to the Pokémon that left,
    minus the damage the incoming Pokémon actually took, both in % of max HP.
  - Reported per switch and summed or averaged per **Coach**.

## Open Questions

Also tracked in `docs/research-questions.md`.

1. **"Threatened" threshold.** What counts as heavy damage: a KO in range, or a % HP cutoff?
   Which roll of the calc range (min, max, mean)?
2. **Which threat.** The opponent's strongest move, the move they actually chose, or an
   expectation over their likely moves?
3. **Known versus actual Sets.** Compute threats from the real **Sets** in the **Full Log**, or from
   what the **Coach** could know at the time (the **Spectator View** plus usage stats)? The second
   judges the decision fairly; the first is simpler.
4. **Full metric list.** Which other per-**Coach** metrics come first (KOs, damage dealt and taken,
   reads, Tera timing, and so on).
