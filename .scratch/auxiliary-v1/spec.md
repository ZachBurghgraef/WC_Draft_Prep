Status: draft, later (comes after `../league-platform-v1/spec.md` works end to end)

# Auxiliary v1: recommender, CPU sparring, win bar

## Problem Statement

Once a **League** runs on the site, newcomers still lack judgment: which Pokémon to **Pick**, how
to practise against next week's opponent, and how to read a **Battle** as it happens.

## Solution

Ship one clear, simple version of each helper first, then add more nuanced alternatives after
the initial deployment.

- A **Recommended Pick** on every turn of the **Draft**.
- **CPU Sparring** against a real opponent's **Roster**.
- A spectator **Win Bar** for live **Battles**.

## User Stories

1. As a **Coach** new to drafting, I want one **Recommended Pick** on my turn, so that I always have a sensible default.
2. As a **Coach**, I want my first **Recommended Pick** to be the highest-**Point Value** **Star** I can afford, so that my **Roster** has a centrepiece.
3. As a **Coach**, I want middle-round recommendations to favour offensive **Synergy** with my **Roster**, so that my team works together.
4. As a **Coach**, I want the recommender to still take a high-value Pokémon left on the board, so that I don't pass up obvious value.
5. As a **Coach**, I want late-round recommendations (picks 6 to 8) to fill my type weaknesses with low-**Point Value** Pokémon, so that I finish with a balanced **Roster** within budget.
6. As a **Coach**, I want a short reason with each **Recommended Pick**, so that I learn why.
7. As a **Coach**, I want to practise against a CPU using any opponent's **Roster**, defaulting to this week's opponent, so that I can prepare for the real **Match**.
8. As a **Coach**, I want the CPU's **Team** to be the opponent's 6 highest-**Point Value** Pokémon with Showdown's most common **Sets**, so that practice resembles the real thing.
9. As a **Coach**, I want the v1 CPU to play a known simple strategy, so that its behaviour is predictable while I learn.
10. As a spectator, I want a **Win Bar** during a live **Battle**, so that I can see who's ahead at a glance.
11. As a **Coach** in a **Battle**, I must never see the **Win Bar** for my own battle while it's live, so that it isn't outside assistance.
12. As a **Coach**, I want the **Win Bar** in the replay of my own **Battle**, so that I can see where the game turned.

## Implementation Decisions

- **Recommender v1 rule (assumes an 8-Pokémon Roster):** pick 1 is the highest-**Point Value** affordable Pokémon; picks 2 to 5 maximise a **Synergy** score with the current **Roster**, overridden by any remaining Pokémon above a value threshold; picks 6 to 8 minimise the **Roster's** uncovered weaknesses among low-**Point Value** Pokémon within the remaining budget.
- **Synergy score** is a placeholder interface (Roster + candidate → number) whose first implementation is a simple offensive-coverage proxy. `../recommender/spec.md` defines it properly.
- **CPU Sparring access:** any **Coach's Roster**, defaulting to this week's opponent; private to the **Coach** sparring.
- **CPU Sparring v1:** **Team** = top 6 by **Point Value** with the most common **Sets** from Showdown usage stats; battler = an established max-damage baseline that never switches and uses its strongest available move.
- **Win Bar v1:** a heuristic from the shared game state in `../player-skill/spec.md` (total health and 1v1s won), not Pokémon remaining (Zach, 2026-12-22). Live, it uses only revealed information plus likely **Sets** from OU, never real ones; a trained model on recorded **Full Logs** later.
- All three run in the Python API as jobs, or in the browser where cheap.

## Testing Decisions

- **Recommender:** given a board state and **Roster**, assert the **Recommended Pick** for each phase; seam is the recommend function.
- **CPU Sparring:** fixed-seed simulator battles; assert **Team** selection and that the battler picks the highest-damage move.
- **Win Bar:** monotonic checks (losing HP or Pokémon never raises a side's estimate, with the assumed **Sets** held fixed).

## Out of Scope

- Several recommendation styles, a defined **Synergy** metric (see `../recommender/spec.md`), team building from 8 or 9 picks, a model-driven battler, a trained win model, bluff and counterfactual analytics. All planned for later.

## Further Notes

- The thresholds and phase boundaries are rough first guesses, meant to be tuned once real drafts exist.
