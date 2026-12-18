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

## Architecture

```
            ┌──────────────────────────────┐
 browser ──▶│ apps/web  (Next.js, TS)       │── reads Showdown data in-process (@pkmn/dex)
            │ planner · prep · replays ·    │
            │ graph explorer · battle       │
            └──────────────┬───────────────┘
                           │ HTTP: POST /jobs, GET /jobs/{id}, POST /kg/sparql
            ┌──────────────▼───────────────┐
            │ services/api (Python, FastAPI)│── analysis jobs (pandas etc.)
            │ jobs · knowledge graph (RDF)  │── RDF graph built from Showdown export
            └──────────────┬───────────────┘
                           │
                   Postgres (league data) · object storage (replay logs)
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
- **Season 1: no battle server of our own.** Players battle on the main Showdown server and we
  import their replays (replay.pokemonshowdown.com serves each replay's log) for analytics.
  The `/battle` page links out to Showdown.
- **Later, if we want our own battles, still without forking:**
  - Run the MIT-licensed `pokemon-showdown` npm package as-is (`npx pokemon-showdown start`).
    League rules go in its config: custom formats (draft legality, clauses) and chat plugins
    (draft commands, result reporting). Upgrading Showdown is then an `npm update`.
  - Players use the official client at play.pokemonshowdown.com pointed at our server, so we
    never touch the client. It's AGPL; if we ever modify it, we'd have to publish our changes.
  - For in-site features (what-if sims, replay playback) use the `@pkmn/sim`, `@pkmn/client`
    and `@pkmn/view` libraries rather than copying Showdown code.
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
  SPARQL, kept as a file on a Railway volume or rebuilt at startup. No separate graph server.
- **Later:** OWL/RDFS reasoning (e.g. infer `wcd:weakTo` on species from their types).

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
- [ ] **M4 Replays.** Season 1's main data source. Ingest Showdown replay links, parse logs in Python (KOs, damage, switches),
  replay viewer with annotations, season leaderboards.
- [ ] **M5 League ops.** Auth, leagues/seasons/coaches, draft room, schedule and standings.
- [ ] **M6 Recommendations and onboarding.** Graph-backed suggestions ("pick X to cover your
  Fairy weakness"), beginner explainers generated from graph paths.

## Deployment

Decided 2026-12-18 (details: `/mnt/project-files/research/hosting-recommendation.md` in the
project files).

| Piece | Host |
| --- | --- |
| `apps/web` (Next.js) | **Vercel Hobby** (free; preview deploy per PR) |
| `services/api` + job worker | **Railway** (no function time limit for long jobs) |
| Postgres | **Railway Postgres** |
| Knowledge graph | Embedded in the API with pyoxigraph |
| Showdown server (not for season 1) | **Railway** (long-lived Node process) |

Vercel alone doesn't fit the back end: functions stop after 5 minutes on Hobby, and
Showdown needs a long-lived stateful process. Expected cost: about $5 to $20 a month on
Railway, $0 on Vercel.

## Open questions

- Auth provider for coaches (Discord login is common for draft leagues).
- League rules to encode first: point budget, tier list format, team size.
