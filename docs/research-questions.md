# Open experiments and research questions

A project-wide log of experiments that are running or planned and research questions that are
still open. Add an entry when something is marked experimental or left open in a spec; move it
to **Closed** with a one-line answer and a link when it's settled.

Each entry: the question, where it came from, and its status (`open`, `running`, `closed`).

## Open

### Player skill in the recommender (paused: don't raise until Zach brings it back)

- **Question:** Should the recommender, and its back-test, account for how good each **Coach** is? If so, how?
- **Source:** `.scratch/recommender/spec.md` (Zach, 2026-12-20). Ignored for now by choice, but Zach asked that it be raised every time the recommender is revisited. Zach paused that on 2026-12-26: leave it out of conversations until Zach comes back to it.
- **Proposed approach (Zach, voice call 2026-12-21):** our **League** is not high level and **Coach** skill varies a lot, so our own results are a noisy measure of **Roster** strength. Use teams drafted in Showdown draft formats, and their results, as the back-test's ground truth; use our own **League**'s **Match** results as a secondary check.
- **Why skill still matters there:** confounding. Good **Coaches** both draft well and win, so a score can look predictive because it tracks who drafted the **Roster**, not how strong the **Roster** is. Public Showdown replays of *ladder* games carry each player's rating, but draft-format replays do not (see the gut check below), so in draft data skill has to be estimated from players' other ladders or fitted from results.
- **Working assumption (Zach, voice call 2026-12-26):** player skill does not matter when judging the recommender, so results are taken at face value and no skill rating is built for it. The catch is the confounding above: a good result may come from a strong player, not a strong **Roster**. The sub-questions below only matter if this assumption is dropped. It does not cover the separate skill score in `.scratch/player-skill/spec.md`.
- **Open sub-questions:**
  - Which skill control to use: the ladder rating in each replay, a rating we fit ourselves (Elo or Glicko) per **Coach**, or comparing the same **Coach** across **Seasons**? These can be combined.
  - Do results transfer? Showdown draft formats and point rules may differ from our **League**'s (ADR 0008), so check that a score that predicts Showdown results also predicts ours before trusting it.
  - How much of our own **League**'s results to hold out for that check, given how few **Matches** a **Season** has.
  - Where the Showdown draft teams and results come from, and whether enough replays carry ratings (overlaps with "Back-test method" below).
  - Attrition / survivorship bias. Zach (voice call 2026-12-21): lower-skill players "may not return as many times". If weaker players play a few games and leave, the data over-represents strong, persistent players: low rating bands are thin and noisy, and a player's later games are a filtered sample (those who kept losing have stopped). Ideas to check: count games per player by rating band; compare first-N-games results of players who stayed vs. left; weight per player rather than per game; and in a mixed-effects model, a per-player random effect helps with uneven game counts but not with *why* players drop out. First look (public replays, 2026-12-21): in `gen9draft`, 571 players appear in 765 replays over six weeks and 227 of them only once; in `gen9natdexdraft`, 945 players in 765 replays over eight days, 590 only once. One replay in a window is not proof of leaving, but the long tail is real.
  - Gut check on one strong player (2026-12-21, `Run2344`, Gen 9 OU 1721 over 2,081 ladder games; write-up with charts kept in the project files, `research/showdown-gut-check/`): 35 public draft replays since August (25 `gen9draft`, 17-8; 10 `gen9natdexdraft`, 6-4), the same six reused for 2 to 6 games in Gen 9 Draft, repeat opponents, so these look like league matches played on Showdown. What this shows about the data:
    - Draft replays carry **no rating** (`rating: null`, no `|rated|` line) and the draft ladders are essentially empty, so skill has to come from each player's ratings on *other* ladders (`/users/<id>.json`). Those are current values, not the rating at game time, and players who mostly play randoms or doubles are rated on a different skill.
    - A replay shows only the six Pokémon brought, not the drafted **Roster**, and not the league's point values or tiers. Scoring a whole **Roster** needs the league's own sheet.
    - Only uploaded replays are searchable, so the sample is whatever players chose to save (another selection effect alongside attrition).
- **Status:** open but paused, with skill assumed not to matter for now (Zach, 2026-12-26). On 2026-12-25 Zach left the recommender unbuilt and this question open; the back-end skeleton answers "not built yet" for recommendations.

### What a lead tells you, and when

- **Question:** At which turn does being ahead start to predict the winner, does Pokémon left say more than total HP, and does that hold for players of different strength? The answer is a check on the **Win Bar**, which plans to use total health and 1v1s won.
- **How to look:** `uv run python -m wcd_api.replays <player>` (in `services/api`) graphs any player's public draft replays and counts how often they won after each event. For many players, `wcd_api.replays.collect` saves their replays once, and `ReplayCache` reads them back (README).
- **First look (2026-12-25, two players, 55 games):** for one, HP at turn 10 said nothing (10 of 16 won when ahead, 13 of 19 when not) and Pokémon left at turn 20 said a lot (10 of 10 when ahead, 4 of 12 when behind). For the other, HP at turn 10 already mattered (6 of 9 against 4 of 11). Far too few games to settle it.
- **Second look (2026-12-25, 40 semi-regular players, 5,096 games):** a lead at turn 10 does matter: they won 65% when ahead on HP (1,411 of 2,166) and 33% when not (725 of 2,215). Pokémon left at turn 20 says more: 78% when ahead (919 of 1,179), 49% when level, 21% when behind (258 of 1,252). Gen 9 Draft alone (2,208 games) looks the same. Still open: comparing HP and Pokémon left at the same turn, and splitting players by strength with something other than these same games, such as ladder rating.
- **Relates to:** "Game-state score" and "Player skill in the recommender": a strong player comes back more often, so a lead means less against them.
- **Status:** open

### Who the cached draft players stand for

- **Question:** Findings from the replay cache come from 40 players picked at random among those with 10 to 30 public Gen 9 Draft games in 150 days, over at least 8 weeks. How far do they hold for our **Coaches**? The cache leaves out people who play once and stop (likely weaker players, as Zach pointed out on 2026-12-21) and every battle nobody uploaded. Are 40 players enough, or should some be picked by ladder rating so weak and strong are both well covered?
- **Relates to:** "Player skill in the recommender". The cache also holds each player's and opponent's ladder ratings on the day they were saved, which is one way to allow for skill.
- **Source:** `services/api/src/wcd_api/replays/collect.py` (2026-12-25)
- **Status:** open

### Loop scoring

- **Question:** Do directed loops (offensive along `covers`, defensive along `resists`) predict **Roster** strength? How should loop length map to a score, and how do loops combine with pairwise metrics? Shorter loops score higher for now.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open (experimental; out of the default score until back-testing supports it)

### What the knowledge graph adds to comparing picks

- **Question:** The planner compares two Pokémon side by side before a **Coach** adds either, such as Rotom-Wash and a cheaper Rotom. What should the knowledge graph add to that comparison, and how should it be shown or graphed?
- **Settled so far (Zach, voice call 2026-12-26):** the first version shows cost, typing, base stats, the key moves each gets, and how points left and the **Roster's** weaknesses change after a swap. The rest belongs to the experimental knowledge graph work, which isn't planned yet.
- **Relates to:** "Loop scoring", and **Synergy** in `.scratch/recommender/spec.md`.
- **Source:** `.scratch/draft-rules/spec.md`
- **Status:** open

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

### Summarizing the Synergy of a whole Team

- **Question:** Can one number say how well all six Pokémon on a **Team** fit together, apart from how strong each is, and does it predict winning?
- **Approach (Zach, voice call 2026-12-31):** work top-down on OU, which has far more games than draft, and use none of our own metrics. Split games by rating (under 1200, 1200s, 1300s, 1400s, 1500 and up), and consider a graph neural network over the six. Later the same day Zach added UU and RU.
- **First look (2026-12-31):** scored on sixes not seen in training, with both players in the same rating group. Learned pair effects add a little to each Pokémon's own strength in OU (55.2% of winners picked, from 54.9%), clearly only below 1300. In UU and RU the gain wasn't clear. The graph network did worse than pairs in OU and no differently in UU and RU.
- **Limits of that look:** low ratings mix new accounts of every level, so an odd six may mark a beginner. A good **Team** also raises its player's rating, which hides its effect inside a rating group.
- **Second look (2026-12-31):** learn from what OU players at 1500 and up put together. Hide one of the six and name it from the other five. The whole five beat adding up pairs (25% right first try, from 24%; popularity alone 7%), but passing messages between Pokémon added nothing clear. A six is scored by how much better its members predict each other than popularity does.
- **Does that score win?** Yes, a little. The same player wins 0.6 to 1.5 points more often for a typical step up in the score (one standard deviation), in every rating group, allowing for each Pokémon's own strength and the six's popularity. A score from pairs alone does as well or better. It isn't proof of cause, and it used every rated game, so a final check needs newer ones.
- **Next (proposed):** check whether the score learned from OU also predicts wins in Gen 9 Draft, and how many draft sixes it can score.
- **Where:** [Team synergy experiments](https://claude.ai/artifact/3cVu2pvQJdnBqvQKhvMjjh) (private to Zach). Scripts and results are in the project files, `research/team-synergy/`.
- **Relates to:** "Loop scoring", "Co-occurrence data source comparison" and "Forcing progress against a team".
- **Status:** running

### Back-test method

- **Question:** Which past Smogon draft leagues to use, how to get their **Rosters** and final standings, which seasons to hold out, and which rank-correlation measure to report.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Battle metric design: good switches and per-Coach metrics

- **Question:** How should "good switches" (% HP saved by switching out of a threatened KO or heavy damage, via the Smogon damage calc) be defined: the threat threshold, which opposing move counts? Which other per-**Coach** metrics come first?
- **Settled so far:** a switch only counts if the opponent actually used a damaging move that turn. Compute it both from real **Sets** and from the **Coach's** visible information, and treat the gap as its own metric. Store damage for every damaging option the opponent had; still open: which option is the baseline for the headline number.
- **Source:** `.scratch/battle-analytics/spec.md` (Zach, 2026-12-20). Per-**Coach** metrics are the focus; league-wide is low priority.
- **Status:** open

### Game-state score: total health and 1v1s won

- **Question:** How should a **Battle's** state be scored from each side's total health and the 1v1s its remaining Pokémon win? Open: how 1v1s handle priority, items, recovery and toss-ups (rules are proposed), status and stalemates (no rule yet), whether crits are ignored, how soft checks feed into the scores, how the two scores combine and become the **Win Bar's** chance to win, and which likely **Set** to assume live.
- **Settled so far:** one calculation is used twice. Live, it uses revealed information plus likely **Sets** and drives the **Win Bar**. After the **Match**, it uses real **Sets**, but judges each decision on what the **Coach** could have known. Total health, not Pokémon left, is the general benchmark. A Pokémon wins a 1v1 if it knocks the other out first, using current health, speed and each side's strongest move. Damage rolls are worst case, not average, so a knockout counts only if it is guaranteed. Every move is assumed to hit until there is a stochastic version. A healthy Pokémon with a setup move is also checked as if it had clicked that move once; healthy means it survives one hit from the Pokémon it faces in that 1v1. Status moves other than sleep get the same one-click check, and every matchup keeps two separate results: with no free turn (both sides just attack), and with a free turn (after taking a hit and using one setup or status move). No free turn is used for status flips, forced switches, trapping and 1v1s lost. A free turn is used for unchecked threats and how valuable a Pokémon still is. The **Win Bar** weighs both equally, so a matchup won only with a free turn is half a win until the move lands. Live, a status or setup move counts only if it has been revealed or is part of the likely **Set**. Scores are recalculated every turn from current health. Soft checks have two proxies: switch-ins remaining (current health divided by damage taken switching in), and how often the 1v1 is still won at a few health levels or against a boosted threat.
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22)
- **Status:** open

### Stochastic 1v1s

- **Question:** Does scoring 1v1s with real odds (hit chance, crits and damage rolls as probabilities) describe a **Battle's** state better than the worst-case rule, enough to be worth the extra computing?
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22). A later experiment; the first version uses worst-case rolls and assumes every move hits.
- **Status:** open (planned for after the first version)

### What each Pokémon contributes to a Match

- **Question:** Which contributions beyond KOs and damage should be tracked for each Pokémon, and how? Open: what else belongs in the list, whether to show how much pressure came from speed or priority (proposed), whether healing includes teammates and passive recovery, whether turning a loss into a toss-up is a flip, how to show hazard damage that sets up another Pokémon's KO, when a switch counts as forced, whether moves that trap and deal damage count as traps, and what counts as stalling out a move's PP. PP isn't in the battle log, so it comes from replaying the input log, or is estimated from moves used in public replays.
- **Settled so far:** no value score. Show each contribution as its own number: 1v1s flipped by paralysis, burn or poison (including Toxic), turns lost to full paralysis, turns skipped to sleep or freeze (no flips, because they flip everything; a Pokémon's own Rest is logged separately), hazard damage credited to whoever set the hazards, damage burns and poison deal over time, damage a burn cuts, damage saved by good switches (credited to the Pokémon that came in), damage absorbed on switching in, forced switches as one number (times it pressured the opponent into switching out or sacking a Pokémon that is losing the 1v1, to show speed control), trapping (turns, whether the target was losing its 1v1, and the payoff, with abilities apart from moves), setup moves used while the opponent used Protect, and those used while the opponent switched (two separate numbers for now), moves stalled out of PP (credit split by how much of the PP each Pokémon used up), healing done and knockouts. Each **Match** also gets a Tera summary, as numbers only with no written interpretation: turn used, 1v1s flipped right away, 1v1s and knockouts enabled later, damage saved, and turns until it paid off.
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22)
- **Status:** open

### Player skill from battle decisions

- **Question:** Can a **Coach's** skill be scored from how they play? Open: how to weight bad switch-ins by matchups (a formula is proposed), which other habits count and how much, how to size the credit for hazard removal, how big the parts of the Tera score are, how to value the turn a survival Tera buys, how many **Battles** are needed (see the filter question below), how to separate skill from **Roster** strength, luck and the opponent's choices, and who sees the score.
- **Settled so far:** all signals are combined, and bad habits reduce the score significantly, starting with the first **Battle** they appear in. A Kalman filter carries the score across **Battles**: it gets harder to move after a few, but never impossible. Each decision is judged by whether it improved the game state, not by how the **Battle** ended. Kills, deaths and 1v1s lost are logged per **Coach** but don't count toward the score, because of luck. Attacking into an obvious immunity or resist is a bad habit, unless that Pokémon switched in that same turn. Early Tera and staying in on a lost matchup are not bad habits in themselves. A sack can still lower the score on the turn it happens, with no special treatment, because a game-winning one keeps earning points on the turns after. Bad switch-ins are the first signal: damage taken on switching in, compared with what the rest of the **Team** would have taken, and weighted by the Pokémon's good matchups. Wasted status moves, ignoring hazards and misjudged speed are set aside. Credit for keeping a sweeper healthy is rejected, because which Pokémon is the sweeper is subjective and the definition becomes circular as its checks drop. Scouting isn't scored either, because it can tell **Sets** apart but can also give the opponent a free turn to boost: what each **Coach** revealed is only logged. Stats based on real **Sets** and the **Full Log** are open to everyone in the **League** once a **Match** ends. Removing hazards with Defog or Rapid Spin raises the score. Tera has one score: the immediate effect of the type change (weighing both 1v1 metrics equally, so a flip in only one earns half credit) plus every later difference, good or bad, including holes it opens for a setup sweeper. It has no fixed cost. The only extra penalty is for a survival Tera that wastes its turn; one with a high-value turn helps heavily.
- **Relates to:** "Player skill in the recommender" above. This is a possible skill measure for our own **League**; whether the recommender uses it is still open.
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22)
- **Status:** open

### How to tune the skill score's filter

- **Question:** A Kalman filter carries each **Coach's** skill score across **Battles**. How should its noise (how much one **Battle's** score varies by chance) and drift (how much skill can change between **Battles**) be set with so few **Matches** in a **Season**? Also open: how uncertain a new **Coach** starts, and whether the score carries over between **Seasons**. Proposed: start at the **League** average with high uncertainty, and add a little uncertainty back between **Battles**.
- **Possible experiment:** on recorded **Battles**, try several settings and see which best predicts each **Coach's** next **Battle** score.
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-23). Decide before the skill score is built.
- **Status:** open

### Neon or Postgres on the VM

- **Question:** Keep Postgres on Neon's free plan, or run it in the same Docker Compose file on the Oracle VM? Neon sleeps after 5 idle minutes, so the first request after a quiet spell waits for it to wake; Postgres on the VM avoids that and the network hop, but backups become ours to run.
- **Privacy (2026-12-23):** on Neon, one more company would hold player data (ADR 0013). A point for keeping it on the VM.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open (not needed for the first deploy: no code uses Postgres yet, 2026-12-22)

### Reliability of Oracle's free Arm VM

- **Question:** Does the Always Free Arm VM stay up without being reclaimed or limited, even on Pay As You Go? Note how long it runs without trouble before the first **Season**.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

### Best defense: item saves and the 1v1 rules

- **Question:** Is half credit right for a hit a Pokémon only survived because of an item? And are the 1v1 rules behind "matchups flipped" right?
- **Decided (Zach, voice call 2026-12-26):** best defense uses damage absorbed on switching in and healing. Moves like Iron Defense also count there, by whether they change the matchup against the Pokémon currently in front, not by how many matchups they change. Setup moves like Swords Dance count for neither defense nor support. In best support each number is its own column that **Coaches** can sort by, and it opens on the average of a Pokémon's places in them.
- **Decided (Zach, voice call 2026-12-30):** a near-knockout counts for less only when an item like Focus Sash kept the Pokémon alive. One it survived on its own counts in full.
- **Proposed (Claude's picks, easy to change):** those hits count for half (`SAVED_BY_ITEM` in `apps/web/src/lib/season/stats.ts`). The items are Focus Sash, Focus Band, and a berry that halves a hit when the full hit would have been a knockout. Abilities like Sturdy count in full. Best defense opens on average place too, over absorbed, healed and matchups flipped.
- **Built 1v1 rules:** the proposed ones in `.scratch/player-skill/spec.md`: each side's lowest rolls against the other's highest, strongest move, priority, recovery, and Leftovers and status damage each turn. A flip has to end in a win. The turn spent boosting isn't counted against the user. Only moves that raise nothing but Defense or Special Defense count, so Bulk Up doesn't. Drain, recoil, weather, terrain, hazards, and sleeping or frozen Pokémon are left out.
- **Limits:** it needs both real **Sets**, so **Matches** played on main Showdown never have flips.
- **First look (2,208 public gen9draft replays, 2026-12-26):** on absorbed plus healed per **Battle**, over Pokémon seen 30 times or more, the top five are Alomomola, Altaria, Umbreon, Toxapex and Arboliva, so the measure finds walls. In a single **Battle**, a Dodrio that lived through a 99% hit still came third. It was holding a Focus Sash, so it now gets half. Items saved a Pokémon on switching in only 24 times in those replays.
- **Not counted in support yet:** what a burn cuts from attacks, 1v1s flipped by a status, screens, hazard removal and Taunt.
- **Relates to:** "What each Pokémon contributes to a Match".
- **Status:** open

### Importing stats from past Seasons' sheets

- **Question:** Which past stats can be imported from the league's old Excel sheets?
- **First look (2026-12-25):** they rank by KOs minus faints, as we do. The KO entries are typed by hand and some don't add up (swapped columns, missing faints), and no replay links are kept, so imported stats need checking first.
- **Source:** `.scratch/site-structure/spec.md` (Zach, 2026-12-23).
- **Status:** open

### Forcing progress against a team

- **Question:** How do you force progress against a team, meaning every answer the opponent has costs them something? Can our knowledge graph experiments find the combinations that do it?
- **Zach's example:** Galarian Slowking uses Future Sight, then Hoopa-Unbound comes in and can click almost any move, because whatever switches in has to take the attack and Future Sight together. This isn't the same as breaking a defensive core.
- **Possible experiment (proposed):** use the graph to find pairs where one Pokémon's delayed or lasting pressure (Future Sight, hazards, status, trapping) hits what normally checks its partner. Then see in replays whether **Teams** with those pairs gain ground more often, allowing for player skill.
- **Relates to:** "Player skill in the recommender", "Loop scoring" and "Game-state score" (a way to measure ground gained).
- **Source:** Learn section planning, `.scratch/learn/battle-strategy.md` (Zach, 2026-12-23). Come back to it when we run the knowledge graph experiments. Zach put the Learn lesson on hold until then.
- **Status:** open

### Do the Learn lessons work?

- **Question:** Do **Coaches** make fewer of the mistakes a lesson covers after playing it? Possible signals: whether their first pick after the rewind is the better play, and how often the same mistake shows up in their **Battles** before and after. Nothing is recorded today.
- **Relates to:** "Player skill from battle decisions", since a **Coach** who improves for other reasons looks the same.
- **Source:** playable Learn lessons, `apps/web/src/lib/learn/` (2026-12-23)
- **Status:** open

### Preparing for a Match left over from an older Season

- **Question:** Should the prep sheet open on the older **Season's** **Rosters** for a **Match** left over from it? Today it only knows the current **Season's**, so a **Coach** has to look at the old draft board instead.
- **Source:** letting **Seasons** overlap, ADR 0016 (2026-12-27)
- **Status:** open

### Playoffs

- **Question:** How do playoffs work, and do they bring **Pools** together? Not designed yet.
- **Settled so far:** **Pools** can play each other during the regular **Season**, depending on the **Season** and its **Schedule** (Zach, 2026-12-24).
- **Source:** `.scratch/site-structure/spec.md` (2026-12-23)
- **Status:** open

### Login inside the embedded Showdown client

- **Question:** Does Showdown login work inside the iframe on the `/battle` page (ADR 0004) on Safari and strict privacy settings, or will most **Coaches** end up on the open-in-new-tab fallback? Check during the first bring-up.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

### How long to keep saved Battles

- **Question:** When M3 starts saving each **Battle**'s **Full Log**, how long are they kept, and what happens to a **Coach**'s name in them once the Coach has left (ADR 0013)?
- **Settled so far (2026-12-25):** no names or chat are saved in them, so nothing has to change when a **Coach** leaves (ADR 0016). They are kept for good until someone decides otherwise.
- **Source:** privacy check (2026-12-23)
- **Status:** open

### How often a battle pass gets in a Coach's way

- **Question:** A pass covers one network for 12 hours (ADR 0011). How often do **Coaches** lose access because their address changes (phones, VPNs, iCloud Private Relay), and is 12 hours right? If it's a nuisance, hosting our own client would let a cookie replace it.
- **Source:** ADR 0011 (2026-12-23)
- **Status:** open

### Arm image size and build time on the VM

- **Question:** How long does `docker compose up --build` take on the 2-core Arm VM, and is the disk enough? The API image's first stage installs the whole web app to run `export-dex`. If builds are slow, build the images in GitHub Actions (free Arm runners) and pull them from GHCR instead of building on the VM.
- **Source:** Docker and Caddy setup (2026-12-21)
- **Status:** open

### SQLite or Postgres for league data

- **Question:** League access data (slots, invites, sessions) runs on SQLite through SQLAlchemy on the API's volume. Keep it there for 12 to 30 users (backups are one file), or move it to Postgres with the job queue? This feeds the "Neon or Postgres on the VM" question above. Switching is a `WCD_DATABASE_URL` change plus a driver. Schema migrations are in place (`docs/migrations.md`, 2026-12-24).
- **Source:** `services/api/src/wcd_api/access/` (2026-12-21)
- **Status:** open

### Where the live view's likely Sets come from

- **Question:** The live view uses likely **Sets** from OU. Do **Sets** built from OU usage stats hold together, given that the stats count moves, items and spreads separately, and how many OU games are enough to trust one? If they aren't good enough, ask Smogon for permission to use the **Sets** in its analyses, which are copyrighted. Proposed fallback for a Pokémon with no OU **Sets**: its own Smogon tier.
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22). Decide before M9.
- **Status:** open

### What counts as a Pin, and how coverage moves are ranked

- **Question:** The strong **Sets** tab finds **Pins**: outcomes one Pokémon's **Set** forces on another. They are offensive only, so walls don't count. Do they go beyond guaranteed one-hit knockouts, and how easily broken can one be before it is left off? Zach's example, Choice Band Hoopa-Unbound's Knock Off on Galarian Slowking, always knocks out a maximum-bulk Slowking holding an ordinary item (128 to 151%), but usually not one with no item (86 to 102%). The tab also shows how well each Pokémon's STAB types cover the other team. After STAB it lists the highest-damaging move of each other type, one per type. Is power times the attacking stat used, leaving out moves that cost a turn, the right way to pick it?
- **Source:** `.scratch/player-skill/spec.md` (Zach, 2026-12-22). Decide before M5.
- **Status:** open. A first version is built with the proposed rules (2026-12-24): one-hit knockouts only, every breaker listed, coverage moves ranked by power times stat. Zach asked to see every move that is a **Pin**, for one chosen Pokémon at a time, with a more accurate move beside any that can miss (2026-12-24). Speed isn't counted. A menu shows the **Pins** after a +1 or +2 boost from a move the Pokémon can learn (Zach, 2026-12-24). Zach to say whether a **Pin** should need to move first, and whether boosts from abilities such as Moxie or Contrary should count.

### Limits on slow graph queries and repeated requests

- **Question:** Any signed-in **Coach** can send a graph query that runs for as long as it likes (one over a 1,000-fact test graph was still going after 15 seconds), and the API has no request limits. What time limit fits real queries, and does the API need request limits for a league of 12 to 30 people?
- **Source:** security check against common flaws in AI-written sites (2026-12-24)
- **Status:** open

### Follow Smogon's newer Gen 9 draft rules?

- **Question:** Smogon's 2026 draft tours allow 2 or 3 **Tera Captains**, where we allow 2 (ADR 0008): is a third captain allowed? They also ban sleep moves other than Yawn, Shadow Tag, Quick Claw, King's Rock and Razor Claw. Which of these does the **League** want? All of them are settings already. The **League's** own spreadsheet also prices some Pokémon differently from Smogon's (Kingambit is 10, or 14 as a captain, not 9 or 13): which list does the first **Season** use?
- **Settled so far:** a **Tera Captain** costs its captain price instead of its **Point Value**, out of the same 90 points (Zach, 2026-12-24). The **Tier List** holds both, and a Pokémon without a captain price can't be one. **Tera Captains** may cost 28 points together, up from 25 (Zach, 2026-12-25).
- **Source:** sign-up post and point sheet for Smogon's Autumn Seasonal 2026 (2026-12-24)
- **Status:** open

### Rules a past Season used that the site can't express

- **Question:** the last **Season's** sheets allow **Rosters** of 8 to 10 Pokémon, but the site has one fixed size: should it take a range, and how does the **Snake Draft** end when **Coaches** stop at different sizes? Five of its twelve **Coaches** had a third **Tera Captain** though its written rules say two: which is right?
- **Since then (2026-12-26):** an **Admin** can correct a finished **Season's** rules, so a limit of three can be entered if that was the rule. A range of sizes still can't be, so a **Roster** of another size is labelled as not fitting.
- **Source:** loading a past **Season's** **Draft** into the site as a test (2026-12-25)
- **Status:** open

### Ties the standings can't break

- **Question:** two **Coaches** can finish level on wins, **Differential** and head to head, for example because they never met. The site gives them the same place. Is there a further tiebreaker when a place decides who makes a playoff?
- **Source:** a past **Season's** standings, where two **Coaches** finished level (2026-12-25)
- **Status:** open

### When Tera Captains lock

- **Question:** **Coaches** choose their **Tera Captains** while drafting (Zach, 2026-12-25) and can still change them afterwards. Until when may they: the first **Match**, a deadline, or never once saved? For now they can change them at any time.
- **Source:** building the live draft (2026-12-24). Decide before M3 checks **Teams** on the **Battle Server**.
- **Status:** open

### Who notices when backups stop

- **Question:** The backup service marks itself unhealthy when a copy fails, but only someone looking at the server sees it. The upload address also expires on a date Zach picks. Should the Admin page show when the last copy was made, or should something message Zach?
- **Source:** ADR 0014 (2026-12-24)
- **Status:** open

### A copy outside the Oracle account

- **Question:** The server and its backups share one Oracle account, so losing the account loses both. Is that worth a second place for copies, given that another company, or Zach's own computer, would then hold (locked) player data?
- **Source:** ADR 0014 (2026-12-24)
- **Status:** open

### Coaches in more than one League

- **Question:** The Leagues page can list several **Leagues**, but the planner, draft room and prep sheet use only the first. Will anyone be in two, so that each page has to know which **League** it is for?
- **Source:** `.scratch/site-structure/spec.md`, question 4 (2026-12-24)
- **Status:** open

### Who picks a site theme, and is a light one wanted

- **Question:** Each **Coach** picks colors and shapes in their own browser (`docs/themes.md`). Should the choice follow them to other devices, should the **League** have a weekly theme, and is a light color theme wanted? In a trial on 2026-12-30, a light palette broke wherever a page wrote its own colors; those now have names, but no light theme has been tried since.
- **Source:** the theming work (2026-12-30)
- **Status:** open

## Closed

### How far a site theme reaches

- **Question:** Does a theme change the whole site or only Home?
- **Answer:** the whole site, as two separate themes, one for colors and one for shapes (Zach, 2026-12-30). Scenery stays on Home for now, which is our assumption. See `docs/themes.md`.
- **Status:** closed

### Which week's Availability is the Weekly Deadline for?

- **Question:** the default **Weekly Deadline**, Sunday 11:59 PM, comes at the end of a week that starts on Monday. Is a week's **Availability** due then, or on the Sunday before the week starts, while it can still be played?
- **Answer:** neither. It's halfway through the **Match's** own week, counted from the day the week starts: 11:59 PM Eastern on the fourth day, so Thursday for a week that starts on a Monday (Zach, 2026-12-26). **Matches** are played in what's left. An **Admin** can change the day and time.
- **Source:** `deadline` in `services/api/src/wcd_api/schedule/rules.py`
- **Status:** closed

### MVP race formula for Pokémon

- **Question:** how should the season's MVP race rank Pokémon, when KOs minus faints favours attackers?
- **Answer (Zach, voice call 2026-12-26):** call it "Best offense" and keep the ranking: KOs minus faints, then most KOs. Indirect KOs go to the Pokémon that caused them, and nobody gets one when a Pokémon knocks itself out. Defense gets its own metrics later (above).

### How much is a Match won by when someone gives up?

- **Question:** a **Coach** gives up with Pokémon still standing. Is the **Differential** the winner's Pokémon left, or the winner's minus the loser's?
- **Answer (Zach, 2026-12-25):** the winner's Pokémon left. A **Forfeit** before the **Match** is different: it's always 3.
- **Where:** `ParsedBattle.margin` in `services/api/src/wcd_api/battles/parse.py`; `FORFEIT_DIFFERENTIAL` in `schedule/rules.py`.

### Where Battle logs are kept

- **Question:** Files on the server, or Oracle's file storage?
- **Answer (2026-12-25):** Neither: in the database, compressed, so today's backups cover them (ADR 0016). 200 public draft replays average 1.9 KB each that way. Replaces the earlier default of files beside the database.
- **Status:** closed

### Which league rules live in the battle server's format file, and which are looked up live

- **Question:** Which rules belong in the committed format file, and which should the **Battle Server** read live so an **Admin** can change them with no deploy? (Zach, 2026-12-21)
- **Answer (2026-12-25):** Clauses are in the file. **Rosters**, League bans and **Tera Captains** are asked of the API for every **Team**, through the Battle Server's plugin (ADR 0016).
- **Status:** closed

### Signing up for the League

- **Question:** When a **Coach** signs up for a **Draft** on the site, do they join a **Pool** straight away, or does an **Admin** approve it?
- **Answer (Zach, 2026-12-25):** Neither: they sign up for the league, and an **Admin** puts them in a **Pool**.
- **Status:** closed

### Does cancelling Discord's token make it ask for permission every time

- **Question:** The API cancels Discord's access token right after sign-in (ADR 0013). Does Discord then show its permission page at every sign-in, and is that worth it?
- **Answer (Zach, 2026-12-24):** Yes, and it's worth it: keep cancelling. After signing out of the live site, Zach was asked for permission again although the site sends `prompt=none`, which skips the page for someone who has already agreed. Cancelling the token is the likely cause; signing in without cancelling wasn't tried. It costs a **Coach** one click per sign-in, about every 30 days.
- **Status:** closed

### Does Caddy see real visitor addresses on the VM

- **Question:** "Open the battle server" lets in the network Caddy says the **Coach** came from (ADR 0011), which had only been checked with local containers. Does Docker hide real addresses on the VM?
- **Answer (2026-12-24, on the VM):** No, it sees them. Zach opened the **Battle Server** from a computer and linked a Showdown name there, while a phone, asked to be on mobile data, got no reply. Not yet tried with two **Coaches** on different networks.
- **Status:** closed

### Guests on the Battle Server

- **Question:** Guests could still open the server and see the lobby's user list. Is that enough for ADR 0007, or should the server drop any connection that doesn't log in?
- **Answer (Zach, 2026-12-23):** No guests: someone is logged in as a **Coach** or not on the server. Until they log in they see nothing, and they're disconnected after 2 minutes. See ADR 0012.
- **Status:** closed

### Real player IPs behind Caddy

- **Question:** Does Showdown see each player's real IP behind Caddy, which its bans and rate limits would need?
- **Answer (2026-12-23):** It no longer should. Showdown is kept from seeing addresses, and each connection gets a made-up one, so nothing by address can hit everyone. See ADR 0013.
- **Status:** closed

### Proving a Coach owns the Showdown name they link

- **Question:** Should the site prove a **Coach** owns the Showdown username they link, so nobody can claim another Coach's name and lock them out?
- **Answer (Zach, 2026-12-21):** Yes, with a quick check at linking rather than Admin approval: a one-time code from `/account`, typed as `/leaguelink CODE` on the Battle Server while logged in as that name. See ADR 0010.
- **Status:** closed

### Recommender graph storage

- **Question:** Store the recommender's edges in Postgres or a graph database?
- **Answer (Zach, 2026-12-20):** Postgres tables, loaded into NetworkX in the Python API for loop and path computation. See `docs/adr/0009-recommender-edges-in-postgres-with-networkx.md`.
- **Status:** closed

### Matchup prep: what goes on the facts tab

- **Question:** What else goes on the matchup facts tab?
- **Answer (Zach, 2026-12-23):** Nothing more. It holds the full type charts, base stats, the speed chart, and **Pins** and STAB coverage. See `.scratch/matchup-prep/spec.md`.
- **Status:** closed

### What the prep sheet's calcs assume without likely Sets

- **Question:** The prep sheet no longer shows likely **Sets**. What should its damage calcs and threat list assume about an opponent's Pokémon?
- **Answer (Zach, 2026-12-22 and 2026-12-23):** The calc shows damage against maximum bulk and no bulk, and the **Coach** can edit any **Set**. There is no threat list, because **Pins** and STAB coverage do its job. See `.scratch/matchup-prep/spec.md`.
- **Status:** closed

### Where the game state is calculated

- **Question:** The game state behind the **Win Bar** needs `@smogon/calc`, which is JavaScript. Calculate it in TypeScript or Python?
- **Answer (Zach, 2026-12-25):** Once, in TypeScript. Live, it runs in the browser; after the **Match**, the server runs the same code. See `apps/web/src/lib/win-bar/`.
- **Status:** closed

### History when a Coach Slot changes hands

- **Question:** **Seasons** belong to **Coach Slots** (ADR 0015), so if someone new claims a slot, would its old **Seasons** look like theirs?
- **Answer (Zach, 2026-12-25):** No. Each **Season** remembers who held each slot. If that **Coach** deletes their account, History shows "former coach" instead of a name (ADR 0013).
- **Status:** closed
