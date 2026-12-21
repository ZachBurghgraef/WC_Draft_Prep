# Open experiments and research questions

A project-wide log of experiments that are running or planned and research questions that are
still open. Add an entry when something is marked experimental or left open in a spec; move it
to **Closed** with a one-line answer and a link when it's settled.

Each entry: the question, where it came from, and its status (`open`, `running`, `closed`).

## Open

### Player skill in the recommender (standing: raise every time)

- **Question:** Should the recommender, and its back-test, account for how good each **Coach** is? If so, how?
- **Source:** `.scratch/recommender/spec.md` (Zach, 2026-12-20). Ignored for now by choice, but Zach asked that it be raised every time the recommender is revisited.
- **Proposed approach (Zach, voice call 2026-12-21):** our **League** is not high level and **Coach** skill varies a lot, so our own results are a noisy measure of **Roster** strength. Use teams drafted in Showdown draft formats, and their results, as the back-test's ground truth; use our own **League**'s **Match** results as a secondary check.
- **Why skill still matters there:** confounding. Good **Coaches** both draft well and win, so a score can look predictive because it tracks who drafted the **Roster**, not how strong the **Roster** is. Public Showdown replays carry each player's ladder rating, so skill can be controlled for directly in that data.
- **Open sub-questions:**
  - Which skill control to use: the ladder rating in each replay, a rating we fit ourselves (Elo or Glicko) per **Coach**, or comparing the same **Coach** across **Seasons**? These can be combined.
  - Do results transfer? Showdown draft formats and point rules may differ from our **League**'s (ADR 0008), so check that a score that predicts Showdown results also predicts ours before trusting it.
  - How much of our own **League**'s results to hold out for that check, given how few **Matches** a **Season** has.
  - Where the Showdown draft teams and results come from, and whether enough replays carry ratings (overlaps with "Back-test method" below).
- **Status:** open (approach proposed; sub-questions not settled)

### Loop scoring

- **Question:** Do directed loops (offensive along `covers`, defensive along `resists`) predict **Roster** strength? How should loop length map to a score, and how do loops combine with pairwise metrics? Shorter loops score higher for now.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open (experimental; out of the default score until back-testing supports it)

### Offence/defence weight schedule

- **Question:** Are the assumed linear endpoints right (pick 1 all offence, last pick all defence)? The shape stays linear by decision; only the endpoints and slope are open.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Type distribution weighting for offensive coverage

- **Question:** Does weighting types by a distribution (for example the remaining **Free Agent** pool, or usage) beat weighting every type equally?
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open (equal weights to start)

### Co-occurrence data source comparison

- **Question:** Which source gives better "drafted together" / "used together" signal: Smogon standard metagame usage (OU, Ubers, all metagames) or past Smogon draft leagues?
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Back-test method

- **Question:** Which past Smogon draft leagues to use, how to get their **Rosters** and final standings, which seasons to hold out, and which rank-correlation measure to report.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Battle metric design: good switches and per-Coach metrics

- **Question:** How should "good switches" (% HP saved by switching out of a threatened KO or heavy damage, via the Smogon damage calc) be defined: the threat threshold, which opposing move counts? Which other per-**Coach** metrics come first?
- **Settled so far:** a switch only counts if the opponent actually used a damaging move that turn. Compute it both from real **Sets** and from the **Coach's** visible information, and treat the gap as its own metric. Store damage for every damaging option the opponent had; still open: which option is the baseline for the headline number.
- **Source:** `.scratch/battle-analytics/spec.md` (Zach, 2026-12-20). Per-**Coach** metrics are the focus; league-wide is low priority.
- **Status:** open

### Neon or Postgres on the VM

- **Question:** Keep Postgres on Neon's free plan, or run it in the same Docker Compose file on the Oracle VM? Neon sleeps after 5 idle minutes, so the first request after a quiet spell waits for it to wake; Postgres on the VM avoids that and the network hop, but backups become ours to run.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open (Neon is the default for now)

### Reliability of Oracle's free Arm VM

- **Question:** Does the Always Free Arm VM stay up without being reclaimed or limited, even on Pay As You Go? Note how long it runs without trouble before the first **Season**.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

### Login inside the embedded Showdown client

- **Question:** Does Showdown login work inside the iframe on the `/battle` page (ADR 0004) on Safari and strict privacy settings, or will most **Coaches** end up on the open-in-new-tab fallback? Check during the first bring-up.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

## Closed

### Recommender graph storage

- **Question:** Store the recommender's edges in Postgres or a graph database?
- **Answer (Zach, 2026-12-20):** Postgres tables, loaded into NetworkX in the Python API for loop and path computation. See `docs/adr/0009-recommender-edges-in-postgres-with-networkx.md`.
- **Status:** closed
