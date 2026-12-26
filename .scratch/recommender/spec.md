Status: draft (decisions from Zach, voice call 2026-12-20; the open questions below are not resolved)

# Recommender: scoring design

This spec defines the **Synergy** score that `../auxiliary-v1/spec.md` left as a placeholder,
and the scoring model that **Recommended Picks** are built on from then on.

> **Paused open question: player skill.** The recommender ignores how good each **Coach** is,
> in the back-test data as well as in live **Drafts**. That is deliberate for now, and
> since 2026-12-26 the working assumption is that player skill does not matter here. Zach paused
> the earlier rule to raise this every time: don't bring it up until Zach comes back to it.
> Proposed approach and its sub-questions (2026-12-21): `docs/research-questions.md`.

## Problem Statement

The v1 recommender (`../auxiliary-v1/spec.md`) uses a placeholder offensive-coverage proxy for
**Synergy** and hard-coded phases (pick 1, picks 2 to 5, picks 6 to 8). There is no defined way
to weigh offence against defence, no use of what real drafters and players actually pair
together, and no way to tell whether a score is any good.

## Solution

A single score per candidate **Pick**: a linear combination of metrics, added to over time. The
metrics read one shared graph of Pokémon relationships. The score is checked by back-testing
against past Smogon draft leagues.

## Implementation Decisions

### Score

- **Linear combination.** `score(roster, candidate) = Σ wᵢ · metricᵢ(roster, candidate)`. New
  metrics are added as new terms over time; nothing else about the shape changes.
- **Offensive coverage synergy.** A candidate scores for hitting types the current **Roster**
  can't hit well. Example: Roaring Moon needs a partner with Fairy coverage.
  - Every type is weighted equally to start.
  - The metric takes a **type distribution** as an input (for example, the types in the
    remaining pool of **Free Agents**), so the weights can change later without changing the
    metric.
- **Defensive synergy.** A candidate scores for resisting or being immune to the types the
  current **Roster** is weak to. Counted alongside offence from the start.
- **Offence to defence over the Draft.** The offensive weight decays linearly and the defensive
  weight grows linearly, driven by pick number. Linear only; this is not a swappable setting.
  Assumed endpoints (not stated on the call, confirm): for pick `k` of an `N`-Pokémon **Roster**,
  `w_off = 1 − (k − 1)/(N − 1)` and `w_def = (k − 1)/(N − 1)`, so pick 1 is all offence and the
  last pick all defence. This replaces v1's hard phase boundaries for the synergy part.
- **Points are a hard constraint, not a score term.** A candidate is only eligible if, after
  taking it, the **Coach** keeps at least 1 point for every **Pick** still to make:
  `budget_left − point_value(candidate) ≥ picks_left_after_this`.

### Co-occurrence data ("drafted together" and "used together")

- The source is configurable. Separate options, not blended:
  - **Smogon standard metagames usage** (teammate stats), selectable per metagame: OU, Ubers,
    or all metagames.
  - **Past Smogon draft leagues** (which Pokémon were drafted onto the same **Roster**).
- Every observation is tagged with its source and a dated snapshot, so a score can be
  reproduced and sources compared.

### One graph, two kinds of edges

- **Rule-based edges**, derived from the type chart: `covers` (hits super-effectively) and
  `resists` (resists or is immune).
- **Observed edges**: `draftedTogether` and `usedTogether`, each tagged with source and snapshot
  date.
- Each recommender metric reads only the edge types it needs.
- Edge type names match `wcd:` terms in `services/api/src/wcd_api/kg/namespaces.py`, reusing
  `poke:` terms where they exist (CLAUDE.md, ADR 0006), so the same edges can be exported to
  the RDF graph if wanted.

### Graph storage (decided 2026-12-20, ADR 0009)

- The recommender's edges are stored in **Postgres** tables, one row per edge with its type,
  source and snapshot date.
- The Python API loads the edges it needs into **NetworkX** for loop and path computation. No
  graph database.
- Rule-based `covers` and `resists` edges are derived from the type-chart facts that the RDF
  knowledge graph (ADR 0006) already holds, so the two never disagree; observed edges live only
  in Postgres.

### Loops (experimental)

- Directed loops in the graph are a proxy for holistic **Roster** synergy: a set of Pokémon that
  cover or protect each other in a cycle, rather than in pairs.
- Both kinds: **offensive loops** (along `covers` edges) and **defensive loops** (along
  `resists` edges).
- Shorter loops score higher, for now.
- Experimental: kept out of the default score until back-testing shows it helps (assumed; confirm).

### Evaluation

- **Back-test against past Smogon draft leagues:** score each drafted **Roster** and check
  whether higher scores rank better finishers higher (a rank correlation per season).
- Hold out some seasons as a test set; tune weights only on the rest.

## Testing Decisions

- Each metric is a pure function of (graph, **Roster**, candidate, inputs) and is unit tested on
  small hand-built cases (for example: Roaring Moon's **Roster** ranks a Fairy-coverage partner
  above one that adds no new coverage).
- The weight schedule: offence weight never rises and defence weight never falls as the pick
  number grows.
- The point constraint: no candidate is ever recommended that would leave fewer points than
  remaining picks.
- The back-test is a repeatable job over a fixed, dated data snapshot, reporting held-out results
  separately from tuning results.

## Out of Scope

- Showing any recommender or **Synergy** output in the replay viewer. Decided by Zach
  (2026-12-20): replays show only battle decisions and battle outcomes, never drafting
  strategy or team synergy.
- Player skill (see the paused open question at the top).
- Non-linear weight schedules or user-selectable schedules.
- Team building from 8 or 9 picks into a 6-Pokémon **Team**.

## Open Questions

The experimental ones are also tracked project-wide in `docs/research-questions.md`.

1. **Player skill.** Paused until Zach brings it back (see top).
2. **Weight schedule endpoints.** Confirm the assumed formula above.
3. **Relation to v1.** Whether M7 ships v1's phase rule first and this score after, or goes
   straight to this score (keeping v1's "highest affordable **Star** at pick 1" as a special case
   or dropping it).
4. **Back-test data.** Which past Smogon draft leagues, how to obtain their **Rosters** and final
   standings, and which seasons are held out.
5. **Loop scoring.** How loop length maps to a score, and how loops combine with pairwise metrics.
