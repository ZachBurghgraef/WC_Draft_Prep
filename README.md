# WC Draft League

A website for running a Pokémon draft league: draft planning, weekly matchup prep,
replay analytics, and a Pokémon knowledge graph that doubles as an onboarding tool for
new players. Built on top of Pokémon Showdown's data and simulator.

See [docs/PLAN.md](docs/PLAN.md) for the full plan and milestones.

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js (TypeScript) front end. Reads Showdown data through `@pkmn/dex`. |
| `services/api` | Python (FastAPI) back end for analysis jobs and the knowledge graph. |
| `docs/` | Plan and design notes. |

## Running locally

Front end (Node 22.12+):

```sh
cd apps/web
npm install
npm run dev            # http://localhost:3000
npm run check          # lint, types, format, unit tests
```

Back end (Python 3.12+, [uv](https://docs.astral.sh/uv/)):

```sh
cd apps/web && npm run export-dex     # writes services/api/data/dex.json from Showdown data
cd ../../services/api
uv sync
uv run uvicorn wcd_api.main:app --reload --port 8000
uv run pytest
```

Testing and linting for every package: [`docs/testing.md`](docs/testing.md).
