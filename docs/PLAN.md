# WC Draft League: plan

_Last updated 2026-12-25._

This is the overview. The detail lives in the files the repo's Matt Pocock skills use:

| File | What it holds |
| --- | --- |
| `GLOSSARY.md` | The league's vocabulary (Coach, Roster, Team, Match, Postponement, …). Use these words. |
| `docs/adr/` | Decisions that are hard to reverse, each with its why. |
| `.scratch/league-platform-v1/spec.md` | Core launch spec: user stories, implementation and testing decisions. |
| `.scratch/matchup-prep/spec.md` | Design philosophy for the matchup prep interface (M5). |
| `.scratch/auxiliary-v1/spec.md` | Later spec: draft recommender, CPU sparring, win bar. |
| `.scratch/recommender/spec.md` | Recommender scoring design: synergy metrics, the graph they read, back-testing. Draft with open questions. |
| `.scratch/league-platform-v1/map.md` + `issues/` | Every product question asked so far and its answer. |
| `.scratch/battle-analytics/spec.md` | Per-coach battle metrics, starting with good switches. Draft. |
| `.scratch/player-skill/spec.md` | Scoring a **Battle's** state and a coach's skill from how they play. Draft with open questions. |
| `docs/research-questions.md` | Project-wide log of open experiments and research questions. |
| `.scratch/site-structure/spec.md` | The site's sections, landing page, pools and matchup entry. Draft with open questions. |
| `docs/migrations.md` | How a change to a database table reaches the live server without losing data. |
| `docs/themes.md` | The site's color and shape themes, and how to add one. |
| `docs/pr-review.md` | How pull requests are reviewed out loud, and the evidence each one must state. |
| `docs/agents/` | Config for the skills (local-markdown issues, default triage labels, one domain). |

## Goal

Lower the skill floor for joining a Pokémon draft league, for Pokémon newcomers and for
Showdown players new to drafting. A fixed roster is much easier to prepare for than the ladder,
and the site makes that advantage easy to use. One website runs the league end to end:

- **Draft planner** and **prep sheet** in the spirit of Pokémon Draft Lab (dark, dense,
  keyboard-friendly prep workspace: scout rosters, build a team, run calcs).
- **Battles and replays** on top of Pokémon Showdown, with per-season analytics.
- **A Pokémon knowledge graph** that powers explanations ("why is Garchomp good into this
  team?") and recommendations, and gives hands-on practice with knowledge graph concepts.

## Constraints

- **Unfunded passion project.** Target $0 a month: free tiers only (see Deployment). Prefer simple, boring choices over scalable ones.
- **12 to 30 users.** No queues, caches or scaling work. A Postgres table is enough as a job
  queue, and one small instance per service is plenty.
- **Public repository.** Never commit secrets: use `.env` files (gitignored) locally and the
  hosts' environment settings in production. Because our code is already public, Showdown's
  AGPL client is less of a constraint: if we ever change it, publishing our changes is no
  extra effort.
- **Invite-only.** The landing page shows only sign-in. Every feature (planner, prep, replays,
  battles, graph) sits behind Discord sign-in, and an account can only be created with an
  invite link from a league admin (ADR 0007).
- **Priority.** Draft prep, the live draft, scheduling and league battles must work end to end
  first. The recommender, CPU sparring, win bar and deeper analytics come after, each starting
  with one simple, clear version.

## Architecture

```
            ┌──────────────────────────────┐
 browser ──▶│ apps/web  (Next.js, TS)       │── reads Showdown data in-process (@pkmn/dex)
            │ planner · prep · replays ·    │
            │ graph · battle · live calc    │
            └──────────────┬───────────────┘
                           │ HTTP: POST /jobs, GET /jobs/{id}, POST /kg/sparql
            ┌──────────────▼───────────────┐  battle  ┌────────────────────────────┐
            │ services/api (Python, FastAPI)│◀─ logs ──│ services/showdown (Node)    │
            │ analysis jobs · knowledge     │          │ pinned pokemon-showdown +   │
            │ graph (RDF, from Showdown     │          │ our formats & plugins       │
            │ data export)                  │          └─────────────▲──────────────┘
            └──────────────┬───────────────┘                        │ SockJS
                           │                         players on the official
                   Postgres (league data) ·          Showdown client
                   battle logs
```

- **TypeScript front end** for everything interactive. Light computations (type coverage,
  speed tiers, damage calcs via `@smogon/calc`) run in the browser or in Next.js server
  components, with no round trip to Python.
- **Python back end** for heavier or data-science work: replay parsing, season stats,
  recommendations, and the knowledge graph. The front end starts a **job** and polls it.
  Today the job runner is in-memory; it becomes a real queue once hosting is chosen.
- **Single source of truth for game data is Pokémon Showdown.** The web app imports it through
  the `@pkmn/*` packages; the Python side gets it from `npm run export-dex`, which writes JSON
  that the knowledge graph is built from. Updating the npm packages updates both sides.

## Pokémon Showdown as a dependency

Decided 2026-12-18 (full write-up: https://claude.ai/artifact/GM5MCgFjrxSoMYvAMmZ47M).

- **Data and logic come from npm packages:** `@pkmn/dex` / `@pkmn/data` for game data,
  `@pkmn/sim` for simulation, `@smogon/calc` for damage calcs. They are pinned in
  `package.json` and bumped with Dependabot/Renovate, so new Showdown releases flow in.
- **Our own battle server is part of the first build** (decided 2026-12-19; no season is
  scheduled yet, so there's time to build the platform). League matches run on it.
- **How, without forking Showdown's source:**
  - `services/showdown` pins the MIT-licensed `pokemon-showdown` package and adds only our own
    files as an overlay: config, custom formats (draft legality, clauses, per-league rules) and
    chat plugins (match reporting, battle recording). A build step copies them into the
    installed server. Upgrading Showdown is a version bump, and our code never mixes with
    theirs. Confirmed on 0.11.11 (ADR 0003).
  - **Battle display (decided 2026-12-20):** the `/battle` page embeds the official
    Showdown client, pointed at our server, in an iframe, with the roster, prep sheet or
    spectator calc beside it. A "Open in new tab" button is the fallback, since logging in
    inside the iframe needs third-party cookies that Safari and strict privacy settings block.
    If that bites, the next step is hosting our own copy of the client on our domain. It's
    AGPL, which only requires publishing our changes, and our repo is public anyway. A fully
    custom battle screen with `@pkmn/client` / `@pkmn/view` stays a "someday".
  - **Silent to strangers** (ADR 0011): Caddy drops any connection to the server unless a signed-in
    coach opened it from that network with the site's "Open the battle server" button.
  - **Invite-only on the server too:** a small private login-hook plugin turns away any
    Showdown username that isn't on the league roster, which the website fills when someone
    accepts an invite. We don't register the server, so it isn't publicly listed.
  - For in-site features (what-if sims, replay playback, live calc) use `@pkmn/sim`,
    `@pkmn/client`, `@pkmn/view` and `@smogon/calc` rather than copying Showdown code.
- **Replays from main Showdown** can still be imported (replay.pokemonshowdown.com serves each
  replay's log) for friendlies or players' outside games.
- Our own pages (planner, prep sheet, replays, graph) live alongside Showdown, not inside it.

## Knowledge graph

### Why and what

The graph stores Pokémon facts as triples (subject, predicate, object):

```
inst:type/fire         wcd:superEffectiveAgainst  inst:type/grass
inst:type/normal       wcd:noEffectOn             inst:type/ghost
inst:species/charmander poke:evolvesTo            inst:species/charmeleon
inst:species/garchomp  poke:hasType               inst:type/dragon
inst:species/garchomp  poke:mayHaveAbility        inst:ability/roughskin
```

It is small and mostly static (it grows when Showdown adds Pokémon, not from user data), which
makes it a good sandbox for learning: modelling, ontologies, SPARQL, inference, and later
graph-backed recommendations.

### Ontology choice

| Option | Notes |
| --- | --- |
| **pokemonkg.org ontology** (chosen as base) | OWL ontology with `Species`, `Type`, `Ability`, `Move`, `evolvesTo`/`evolvesFrom`, `hasType`, `mayHaveAbility`, `learnsMove`. No type-matchup terms. Docs: [pokemonkg.org/ontology](https://akswnc7.informatik.uni-leipzig.de/dstreitmatter/archivo/pokemonkg.org/ontology/2024.01.02-101905/ontology_type=generatedDocu.html). |
| [LinkML Pokémon model](https://vladistan.github.io/linkml-pokemon) | Schema-first (generates Python/TS classes and OWL). Good reference if we want codegen later. |
| Property graph (Neo4j etc.) | Popular for Pokémon demos, but not triples/ontologies; less useful for learning RDF. |

Decision: reuse `poke:` terms where they exist and define our own `wcd:` terms for what's
missing (type matchups, base stats, Smogon tier, and later draft-league concepts such as
`wcd:draftedBy`, `wcd:pointCost`, `wcd:checks`, `wcd:counters`). Namespaces live in
`services/api/src/wcd_api/kg/namespaces.py`.

### Storage and query

- **Now:** rdflib in memory, built at startup from `data/dex.json` (~13.5k triples), queried with
  SPARQL via `POST /kg/sparql`. Serialized to Turtle with `python -m wcd_api.kg.build`.
- **Next (chosen with hosting):** move storage to **pyoxigraph**, an embedded RDF store with
  SPARQL, kept as a file on the API container's disk or rebuilt at startup. No separate graph server.
- **Later:** OWL/RDFS reasoning (e.g. infer `wcd:weakTo` on species from their types).

## Battle recording and analytics

We record every league battle on our own servers in **two views**, because the interesting
metrics come from the gap between them:

| View | What it contains | How we get it |
| --- | --- | --- |
| **Full Log** | Everything: full sets (moves, items, EVs, Tera type), exact HP, every choice each player made, and the RNG seed (Showdown's *input log*). | Our server's recording plugin writes the full log and input log when a battle ends. |
| **Spectator View** | What an opponent or spectator could see at each turn: revealed moves, HP %, items only once revealed. | Showdown already splits each battle message into private and public lines; the plugin keeps the public stream alongside. |

Both are stored per battle in the database, compressed, so its backups include them (ADR 0016), and parsed by
the Python service. The full log opens to the whole league once the match ends.

**What this enables**

- **Bluffs:** at each turn, compare what the spectator view implies the player could have
  (possible sets from usage data and team sheets) against what they actually had. A bluff is
  an action that made the opponent believe something false. We score how it turned out by the
  opponent's next choices and the turns that followed.
- **Counterfactuals ("how else could it have gone"):** the input log plus the seed replays a
  battle exactly in `@pkmn/sim`. Change one choice at turn N and simulate forward many times to
  estimate how much that decision mattered.
- **Team vs team strength:** simulate the two drafted rosters against each other (with
  heuristic or search-based players) to estimate matchup win rates before a week, then compare
  with what happened.
- **Season stats:** KOs, damage dealt and taken, switches, reveal timing, prediction rate.

**Live calc panel (spectators only).** While a league battle runs, spectators and casters on
our site see a live panel: current HP and boosts from the public stream, damage ranges from
`@smogon/calc` using revealed information plus likely sets from OU, never the real ones. It is never
shown to the two players while their battle is live: the site checks the viewer isn't a
participant, and the panel can run on a short delay. Once the battle ends, its replay shows everyone the same live calc and
win bar. Players get the same calc for prep before the match.

**Replays from main Showdown** only carry the spectator view. For those we merge in the team
sheet if the coach submits one; exact HP, RNG and counterfactuals need a battle on our server.

## League rules (defaults)

All of these are per-league settings an admin can change. Full detail and the reasoning are in
the core spec, ADR 0008 and the question tickets.

- **Format:** Gen 9 6v6 singles on Showdown's `[Gen 9] Draft` ruleset with Tera preview, best of
  one, no ties, closed team sheets (opponents see your Roster, not your Sets). The code supports
  several formats; only this one ships.
- **Sets after a match:** once a match ends, both players' full sets are open to the whole league,
  including anything never revealed in the battle.
- **Pools:** a season can have several pools of coaches. Each drafts at its own time on its own
  board; a coach is in one pool, and all pools share one point list and rules.
  Coaches from different pools can play each other if the admin schedules it.
- **Draft:** live snake draft on our site, 8 Pokémon, 90-point budget, Smogon's Gen 9 Draft
  rules. Point values come from the most recent Smogon Gen 9 draft pool. Two Tera Captains
  worth at most 28 points together, each at its captain price instead of its normal one, out of
  the same 90. League bans on Last Respects, Shed Tail and Moody, plus
  items unreleased in SV. 5-minute pick timer: if it runs out the turn is skipped and the coach
  makes a catch-up pick on their next turn, never sooner. Missed picks add up. Async drafting comes later.
- **Free agency:** up to five free-agent trades per coach in the first half of the season; no
  coach-to-coach trades. A trade made after a week's deadline counts from the next week. Tera
  Captain changes work the same way with their own limit of two, and replacing one traded away is free.
- **Schedule:** an admin enters the matchups (a round robin can be the starting point), and can
  hide a rivalry week's matchups until that week, plus a catch-up week at the end.
- **Matches:** coaches enter availability by a weekly deadline (set at season setup, default
  11:59 PM Eastern on the week's fourth day, so Thursday for a week that starts on a Monday) and the site matches a time, or they pick one. Agreed times are
  visible to the whole league. Coaches have ±5 hours around the agreed time. No overlap or a
  missed window postpones the match a week, with no limit, but after more than two
  postponements an admin can force a forfeit. Missing the availability deadline is a forfeit
  (loss and −3 differential, opponent win and +3); if both miss it, both forfeit. A no-show
  alerts the admins.
- **Standings:** wins, then differential (KOs scored minus KOs taken), then head to head.
- **Spectating:** live calc and win bar are for spectators only while a battle is live. In the
  replay afterwards, everyone sees them.

## League data

Relational data (lives in Postgres, not the graph; until Postgres is wired in, the access tables
`league`, `coach`, `coach_slot`, `invite`, `session` use SQLite through SQLAlchemy and move with a
`WCD_DATABASE_URL` change): `League`, `Season`, `Coach`, `CoachSlot`, `Invite`,
`TierEntry` (point values and bans, per season), `Pool`, `Draft` and `DraftEvent` (picks and skips),
`FreeAgentTrade`, `Week`, `Match`, `Availability`, `Postponement`, `Battle` (full log,
spectator view), `BattleStat`. The graph links to
these by IRI when a feature needs both (e.g. "teams in this season weak to Ground").

### The back end skeleton

Everything below has its tables, routes and rule functions, but no behaviour. Paths are under
`services/api/src/wcd_api/` unless they start with `apps/`. A route already checks who is asking, then answers 501 `not-built-yet` with its milestone.

| Area | Where | Milestone |
| --- | --- | --- |
| **Schedule**, **Availability**, **Matches**, standings | `schedule/` | M4 |
| Searching saved **Battles** | `battles/routes.py` | M6 |
| Saved **Sets** and notes | `prep/` | M5 |
| Recommender and its back-test | `recommender/` | M7 |
| **CPU Sparring** | `prep/sparring.py` | M8 |
| **Win Bar** | `apps/web/src/lib/win-bar/` | M9 |
| **Events** and History | `home.py` | none yet |

To build one, follow `not_built.py`. Not in the skeleton, because they aren't fully designed: playoffs,
best defense and the player skill score. Also left out: the saved job queue (M3), which waits on
Postgres, the recommender's edge table, which waits on its data source, and the graph explorer's queries (M10).

## Milestones

Core first (M1 to M6), then auxiliary features (M7 onward).

- [x] **M0 Scaffold.** Repo reset, Next.js app with nav and pages, FastAPI service with job
  runner, knowledge graph builder and tests, CI.
- [x] **M0.5 Testing structure.** Linters (ESLint, Prettier, tsc; Ruff, mypy), Vitest and
  Playwright for the site, planned tests for every milestone, all in CI (`docs/testing.md`).
  The game format is injected as a `GameFormat` (Gen 9 6v6 singles is the only one).
- [ ] **M1 Access and league setup.**
  - [x] Discord sign-in (tested against a local stand-in until the Discord app exists), one-time
    **Invite Links** per **Coach Slot**, every feature page behind sign-in, `/admin` for slots
    and invites, `/account` to link a Showdown username, proved with a one-time code typed on the
    battle server (ADR 0010).
  - [x] The battle server gives strangers no reply (ADR 0011), and shows nothing to anyone who
    isn't logged in as a coach (ADR 0012).
  - [x] Little kept about people (ADR 0013): scrambled Discord IDs, expired records deleted,
    Coaches can delete their account and Admins can remove a Coach, and the battle server learns no
    addresses and sends nothing to the main Showdown site.
  - [x] Season setup at `/admin/season`: rules, **Pools**, draft order and time, and the **Tier List**,
    edited one by one or pasted from a spreadsheet. Schema migrations (`docs/migrations.md`).
  - [x] Smogon's latest Gen 9 draft point values (Autumn Seasonal 2026) as the default
    **Tier List**. `wcd_api.dev.smogon_tier_list` makes a new snapshot from a newer sheet.
  - [x] **Admins** can open a past **Season** at `/admin/season` and correct its rules and **Tier List** once every
    **Draft** in it is finished. A **Roster** that no longer fits is labelled, never changed (ADR 0015).
- [x] **M2 Draft planner and live draft.** Planner with point budget, type coverage, saved
  boards and two Pokémon compared side by side. Live snake draft room with the pick timer, skipped and catch-up picks, admin pause and
  undo, Tera Captains chosen with the pick or after the draft (ADR 0015). Planner, draft and trades
  follow one set of rules (`shared/draft-rules.json`). Both show the Tier List as a draft board, one
  column per Point Value with Tera Captain prices.
- [ ] **M3 Battle server.** `services/showdown` overlay on the pinned `pokemon-showdown`
  package (confirmed to work on 0.11.11). Deployed on the free VM.
  - [x] Roster-only login filter (done with M1 access, ADR 0010).
  - [x] `[Gen 9] WC Draft Match` format. Before a **Match** the API checks each **Team** against the **Coach's**
    **Roster** and the League bans, and only **Tera Captains** can Terastallize.
  - [x] Every finished **Match** is saved with its **Full Log**, input log, **Spectator View** and both exact **Teams**,
    and decides the result (ADR 0016).
  - [x] The Battle page shows a scrimmage's stats when it ends, and saves nothing.
  - [ ] `/battle` page embedding the official client with an open-in-new-tab fallback.
- [ ] **M4 Scheduling and results.** Admin-entered matchups with an optional
  round-robin start, hidden rivalry weeks, availability entry and time matching,
  weekly deadline, match window, postponements, forfeits, no-show alerts, league-wide match
  times, catch-up week, automatic results from the battle server, standings, free-agent trades.
  - [x] **Free Agent Trades** from the league page, limited by the **Point Budget**, a number per
    **Coach** and a last day, both set at `/admin/season`. The whole **League** sees every trade.
  - [x] Limit **Tera Captain** changes after the **Draft**, two per **Coach** by default, set there too.
  - [ ] Playoffs and face-offs (`.scratch/league-platform-v1/issues/04-standings-tiebreakers.md`).
  - [x] Filter **Free Agents** with blocks a **Coach** adds: type combo, ability, base stats and kinds of
    move (such as pivoting or hazard removal).
  - [x] Show the **Schedule** and standings on the league page: this week's **Matches** first, every
    **Pool's** table beside them, and a **Rivalry Week** hidden until it begins.
  - [x] A **Battle** on our server, or a replay link from the main Showdown site, decides its **Match**.
  - [x] Let an **Admin** enter the **Schedule** at `/admin/schedule` (with a round robin to start from), and
    a **Forfeit** or a corrected result on the **Match's** page.
  - [x] The two **Coaches** agree a **Match** time or a **Postponement** on the **Match's** page. A missed
    **Match Window** postpones by itself, and an **Admin** can force a **Forfeit** only after more than two
    **Postponements**, or once the **Weekly Deadline** passed with no time agreed.
  - [x] **Availability**: enter it, find a time from both, postpone when there's none, and **Forfeit** when it's missing.
    The API checks each minute, and leaves a deadline it didn't see pass to an **Admin**.
  - [x] **Coaches** can say they'll be late, and **Admins** are told about **No-shows** and **Matches** that need
    a decision, on the league page and at `/admin`.
  - [ ] A reminder before the **Weekly Deadline**, outside the site (needs a Discord bot or email).
  - [ ] Work out the last day for trades (the first half of the weeks) from the **Schedule**.
- [ ] **M5 Prep sheet.** Pick an opponent, see their roster, threats,
  speed comparison (no likely or earlier sets), calcs prefilled from both rosters via `@smogon/calc`,
  and a matchup facts tab that finds pins (knockouts a certain set forces) and
  STAB coverage for both rosters, never from the opponent's real sets.
  - [x] Speed chart (`apps/web/src/components/speed-chart.tsx`, shared with Learn).
  - [x] Shows the coach's drafted **Roster** against an opponent they choose, reached from `/leagues`.
    Picks show as soon as they are made. A sample opponent stands in until another coach has one.
  - [ ] Open on this week's opponent, once M4 has a schedule.
  - [x] Main view: base Speed list, type gaps, support moves.
  - [x] Matchup facts tab: speed chart, full type charts, base stats.
  - [x] Pins and STAB coverage on the facts tab. Clicking a move adds it to the week's set, saved in the browser.
    Menus above them Terastallize a Pokémon on each team, and one in Pins boosts first by +1 or +2.
  - [ ] Save the week's sets in the database once seasons are there, and offer only Tera Captains in
    the Tera menus.
  - [ ] Team builder, damage calc, notes.
- [ ] **M6 Spectating and replays.** Live spectator view with the live calc hidden from the
  players, replay viewer with live calc afterwards, per-Pokémon battle stats (KOs, damage,
  switches, reveals), import of main Showdown replays as a secondary source.
  - [x] Command-line tool that graphs any player's public draft replays (`wcd_api.replays`, see the
    README). Its timeline reader (`replays/timeline.py`) is separate from the graphs, for the replay
    viewer, battle stats and win bar to build on.
  - [x] Replay cache of 40 semi-regular draft players, for analyses to read again and again without
    downloading (`replays/cache.py`, filled by `wcd_api.replays.collect`).
  - [x] Watch a finished **Battle** again on its **Match's** page, in Showdown's own battle scene, with
    the play-by-play, turn slider, speed and either side's view.
  - [ ] Search the finished **Battles** by **Coach**, Pokémon, week or **Pool**, and the **Live Calc** in the replay.
  - [x] Per-Pokémon stats (KOs, indirect KOs, faints, damage, switches, what was revealed) from our own
    **Battles** and from replays: a page for each **Match** with both **Teams**, and **Coach** stats and
    the best offense, defense and support on Results.
  - [x] Moves like Iron Defense count toward best defense when they flip the 1v1 against the Pokémon in front. The
    1v1 calculation (`apps/web/src/lib/one-on-one/`) is for the win bar and the other matchup stats to build on.
  - [x] A hit a Pokémon only survived because of an item, such as Focus Sash, counts for half in best defense.
- [ ] **M7 Draft recommender v1.** One recommended pick per turn: top-point star first, then
  offensive synergy (placeholder score) unless a high-value Pokémon is still on the board, then
  low-point picks that fill weaknesses for picks 6 to 8.
- [ ] **M8 CPU sparring v1.** Spar against any coach's roster (default this week's opponent):
  their 6 highest-point Pokémon with Showdown's most common sets, against a max-damage bot that
  never switches.
- [ ] **M9 Win bar v1** for spectators and replays, from the shared game state (total health and
  1v1s won, `.scratch/player-skill/spec.md`), using revealed information plus likely sets.
- [ ] **M10 Knowledge graph explorer.** Browse entities, canned SPARQL ("what resists Fire and
  Ice?"), inferred species weaknesses, moves and learnsets; feeds beginner explainers.
- [ ] **Learn** (not tied to a milestone; needs only sign-in).
  - [x] 31 playable lessons at `/learn`: watch the mistake as a replay, rewind, make the better play.
    Positions live in `apps/web/src/lib/learn/lessons/`; `@pkmn/sim` plays them out at build time and
    Showdown's own battle scene animates the log in a sandboxed iframe.
  - [x] The speed tiers lesson uses the prep page's speed chart instead of numbers.
  - [ ] Draft terms, drafting lessons, and links from other pages to the lesson that fits.
- [ ] **Site layout** from Zach's sketch (`.scratch/site-structure/spec.md`): a main page with the Event Board, Leagues,
  Practice and Learn.
  - [x] Every page has its place, and "Try it out" takes the prep sheet's matchup to Practice.
  - [x] Signing up: a **Coach** signs up for the **Season** and an **Admin** puts them in a **Pool**.
  - [ ] Fill in the parts marked "to come" as their milestones land.
- [ ] **Later:** a defined synergy metric (design in `.scratch/recommender/spec.md`) and glossary pass, several recommendation styles,
  team building from 8 or 9 picks, a model-driven battler, a trained win model, a player skill score
  (design in `.scratch/player-skill/spec.md`), bluff scoring,
  counterfactual sims, team-vs-team strength, async drafting.

## Deployment

Decided 2026-12-18 (details: `/mnt/project-files/research/hosting-recommendation.md` in the
project files).
Step-by-step setup for the first deploy: `docs/deployment-checklist.md`. The Docker Compose
stack (Caddy, API, Battle Server) is in `deploy/`, with a local smoke test: `deploy/README.md`.

| Piece | Host | Cost |
| --- | --- | --- |
| `apps/web` (Next.js, invite-gated) | **Vercel Hobby** (non-commercial fits) | $0 |
| `services/showdown` + `services/api` + light worker | **One Oracle Cloud Always Free Arm VM** (2 cores, 12 GB), Docker Compose with Caddy for HTTPS | $0 |
| Postgres | **Neon free plan** (or Postgres in the same VM) | $0 |
| Heavy, occasional jobs (season-wide sims, graph rebuilds) | **GitHub Actions** on the public repo, never with player data (ADR 0013) | $0 |
| Knowledge graph | pyoxigraph file inside the API container | $0 |

A real VM keeps WebSockets open with no platform proxy in between, and Showdown runs as the
single instance it needs to be.

Things to handle:
- **Idle reclaim:** Oracle can reclaim Always Free VMs that look idle for 7 days. Upgrading the
  account to pay-as-you-go (still $0 inside the free limits) avoids it.
- **We run the box:** OS updates, and deploys via a GitHub Action over SSH
  (`git pull && docker compose up -d`).
- **Backups:** encrypted copies of the league data in private Oracle storage, kept 30 days
  (ADR 0014). `deploy/backup-test.sh` rehearses losing the server and restoring it.
- **Deploys end in-progress battles.** Deploy only between league games, and drain battles
  first with Showdown's lockdown command.

Fallbacks: Google Cloud's free e2-micro (1 GB, tight but workable), or a Hetzner VPS at about
$7 a month. If the league outgrows this, the paid Fly.io setup is written up in
`/mnt/project-files/research/hosting-recommendation.md`, which this section follows.
Vercel alone doesn't fit the back end: functions stop after 5 minutes on Hobby, and Showdown
needs a long-lived stateful process.

## Open questions

The recommender design has its own open questions in `.scratch/recommender/spec.md`, including
one on player skill that is paused until Zach brings it back.
Every other product question asked so far is answered in
`.scratch/league-platform-v1/issues/`. A few answers rest on stated assumptions (marked
"Assumed" in each ticket) that are worth a quick confirmation.
