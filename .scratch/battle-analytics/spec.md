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
  - Only counted if the opponent actually used a damaging move that turn. If they switched,
    used a status move, or otherwise did no damage, the turn is left out of the total (Zach,
    2026-12-20).
  - Reported per switch and summed or averaged per **Coach**.
  - **Computed twice** (Zach, 2026-12-20): once from the real **Sets** in the **Full Log**
    (perfect information), and once from what the **Coach** could see at the time (the
    **Spectator View** plus usage stats). Unrevealed moves, such as coverage an opponent is
    holding back or scouting with, make these differ.
  - **The gap between the two is its own battle-decision metric:** how far a **Coach's**
    decisions under their visible information differ from what perfect information would say.

## Open Questions

Also tracked in `docs/research-questions.md`.

1. **"Threatened" threshold.** What counts as heavy damage: a KO in range, or a % HP cutoff?
   Which roll of the calc range (min, max, mean)?
2. **Which threat.** Given that the opponent did use a damaging move: is "the threatening move"
   the move they actually used, their strongest move, or an expectation over their likely moves?
3. **Full metric list.** Which other per-**Coach** metrics come first (KOs, damage dealt and taken,
   reads, Tera timing, and so on).
