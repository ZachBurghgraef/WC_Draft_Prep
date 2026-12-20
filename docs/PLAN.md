# WC Draft League: plan

_Last updated 2026-12-18._

## Goal

One website that runs a Pokémon draft league end to end and makes it easy for new players
to learn competitive Pokémon:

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
- **Invite-only.** The landing page can be public, but every feature (planner, prep, replays,
  battles, graph) sits behind sign-in, and an account can only be created with an invite link
  from a league admin.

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
                   object storage (battle logs)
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
    theirs. (First task of M4: confirm the overlay loads cleanly on the current release.)
  - **Battle display (decided 2026-12-20):** the `/battle` page embeds the official
    Showdown client, pointed at our server, in an iframe, with the roster, prep sheet or
    spectator calc beside it. A "Open in new tab" button is the fallback, since logging in
    inside the iframe needs third-party cookies that Safari and strict privacy settings block.
    If that bites, the next step is hosting our own copy of the client on our domain. It's
    AGPL, which only requires publishing our changes, and our repo is public anyway. A fully
    custom battle screen with `@pkmn/client` / `@pkmn/view` stays a "someday".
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
| **Omniscient log** | Everything: full sets (moves, items, EVs, Tera type), exact HP, every choice each player made, and the RNG seed (Showdown's *input log*). | Our server's recording plugin writes the full log and input log when a battle ends. |
| **Spectator view** | What an opponent or spectator could see at each turn: revealed moves, HP %, items only once revealed. | Showdown already splits each battle message into private and public lines; the plugin keeps the public stream alongside. |

Both are stored per battle (raw logs in object storage, parsed turns in Postgres) and parsed by
the Python service.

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
`@smogon/calc` prefilled with sets from the draft rosters. It is never shown to the two players
in that battle: the site checks the viewer isn't a participant, and the panel can run on a
short delay. Players get the same calc for prep before the match.

**Replays from main Showdown** only carry the spectator view. For those we merge in the team
sheet if the coach submits one; exact HP, RNG and counterfactuals need a battle on our server.

## League data

Relational data (lives in Postgres, not the graph): `League`, `Season`, `Coach`, `Team`,
`DraftPick` (species, cost, round), `Week`, `Match`, `Replay`, `ReplayStat`. The graph links to
these by IRI when a feature needs both (e.g. "teams in this season weak to Ground").

## Milestones

- [x] **M0 Scaffold.** Repo reset, Next.js app with nav and pages, FastAPI service with job
  runner, knowledge graph builder and tests, CI.
- [ ] **M1 Draft planner.** Point-budget draft board, tier list import, type coverage (started),
  speed tiers, saved boards.
- [ ] **M2 Knowledge graph explorer.** Graph page that browses entities and runs canned SPARQL
  ("what resists Fire and Ice?"); species-level inferred weaknesses; add moves and learnsets.
- [ ] **M3 Prep sheet.** Pick an opponent, see roster, likely sets, threats, speed comparison,
  calc shortcuts via `@smogon/calc`.
- [ ] **M4 Battle server.** `services/showdown` overlay on the pinned `pokemon-showdown`
  package: league formats from draft rosters, recording plugin that saves the omniscient log,
  input log and spectator stream, deploy with Docker Compose on the free VM, roster-only login plugin, `/battle` page
  embedding the official client with an open-in-new-tab fallback.
- [ ] **M5 Replays and analytics.** Log parsing in Python (KOs, damage, switches, reveals),
  replay viewer with annotations, live spectator calc panel, bluff scoring, counterfactual
  sims from the input log, team vs team matchup sims, season leaderboards. Import of main
  Showdown replay links as a secondary source.
- [ ] **M6 League ops.** Invite-link sign-up and sign-in (features gated behind it),
  leagues/seasons/coaches, draft room, schedule and standings. Pull the invite gate earlier,
  before the first deploy that exposes features publicly.
- [ ] **M7 Recommendations and onboarding.** Graph-backed suggestions ("pick X to cover your
  Fairy weakness"), beginner explainers generated from graph paths.

## Deployment

Decided 2026-12-18 (details: `/mnt/project-files/research/hosting-recommendation.md` in the
project files).

| Piece | Host | Cost |
| --- | --- | --- |
| `apps/web` (Next.js, invite-gated) | **Vercel Hobby** (non-commercial fits) | $0 |
| `services/showdown` + `services/api` + light worker | **One Oracle Cloud Always Free Arm VM** (2 cores, 12 GB), Docker Compose with Caddy for HTTPS | $0 |
| Postgres | **Neon free plan** (or Postgres in the same VM) | $0 |
| Heavy, occasional jobs (season-wide sims, graph rebuilds) | **GitHub Actions** on the public repo | $0 |
| Knowledge graph | pyoxigraph file inside the API container | $0 |

A real VM keeps WebSockets open with no platform proxy in between, and Showdown runs as the
single instance it needs to be.

Things to handle:
- **Idle reclaim:** Oracle can reclaim Always Free VMs that look idle for 7 days. Upgrading the
  account to pay-as-you-go (still $0 inside the free limits) avoids it.
- **We run the box:** OS updates, and deploys via a GitHub Action over SSH
  (`git pull && docker compose up -d`).
- **Deploys end in-progress battles.** Deploy only between league games, and drain battles
  first with Showdown's lockdown command.

Fallbacks: Google Cloud's free e2-micro (1 GB, tight but workable), or a Hetzner VPS at about
$7 a month. If the league outgrows this, the paid Fly.io setup is written up in
`/mnt/project-files/research/hosting-recommendation.md`, which this section follows.
Vercel alone doesn't fit the back end: functions stop after 5 minutes on Hobby, and Showdown
needs a long-lived stateful process.

## Open questions

- Sign-in method behind the invite link (Discord login is common for draft leagues; email
  magic links are the fallback).
- League rules to encode first: point budget, tier list format, team size.
