# WC Draft League

A website for running a Pokémon draft league: draft planning, weekly matchup prep,
replay analytics, and a Pokémon knowledge graph that doubles as an onboarding tool for
new players. Built on top of Pokémon Showdown's data and simulator.

See [docs/PLAN.md](docs/PLAN.md) for the full plan and milestones.

## Layout

| Path | What it is |
| --- | --- |
| `apps/web` | Next.js (TypeScript) front end. Reads Showdown data through `@pkmn/dex`. |
| `services/api` | Python (FastAPI) back end: league access (invites, sign-in), seasons and the live draft, analysis jobs and the knowledge graph. |
| `services/showdown` | Our overlay on the pinned Pokémon Showdown server: the roster login filter, later formats and recording. |
| `deploy/` | Docker Compose and Caddy for the back end on one VM. |
| `docs/` | Plan and design notes. |

New work goes to the `dev` branch first, then to `main`: [docs/branches.md](docs/branches.md).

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

### Signing in locally

Every feature page needs a session, and accounts come only from invite links (ADR 0007). No
Discord app is needed: a stand-in (`wcd_api.dev.fake_discord`) speaks Discord's sign-in
endpoints and lets you be any Discord user by typing a name. Three terminals:

```sh
# 1. Discord stand-in
cd services/api && uv run uvicorn wcd_api.dev.fake_discord:app --port 8099

# 2. API, pointed at the stand-in
cd services/api
export WCD_ID_KEY=dev DISCORD_CLIENT_ID=dev DISCORD_CLIENT_SECRET=dev DISCORD_API_URL=http://localhost:8099/api
uv run uvicorn wcd_api.main:app --reload --port 8000

# 3. Site, pointed at the API and the stand-in
cd apps/web
DISCORD_CLIENT_ID=dev DISCORD_AUTHORIZE_URL=http://localhost:8099/oauth2/authorize npm run dev
```

Then make the league and its first Admin invite, and open the printed link:

```sh
cd services/api && uv run python -m wcd_api.access.cli create-league "WC Draft League"
```

Sign in as any name; you're the Admin. `/admin` makes more **Coach Slots** and their invite
links (open them in a private window to be another coach), and `/account` gives a code that
links a Showdown username once you type the code it shows on the battle server. For real
Discord, unset the two `*_URL` variables and use the
Discord app's client ID and secret.

## Graph a player's Showdown history

```sh
cd services/api && uv run python -m wcd_api.replays <username>
```

Downloads the player's public draft replays from the main Showdown site and draws the season
overview, every match turn by turn, their biggest comeback, longest match and closest loss, and how
the lead moves by turn. Everything goes to `services/api/data/replays/<username>/`, which git ignores.
Pick formats with `--format gen9draft` and dates with `--since` and `--until`.

### Many players at once

```sh
cd services/api && uv run python -m wcd_api.replays.collect
```

Picks 40 semi-regular Gen 9 Draft players at random and saves all their public draft replays, plus
the ladder ratings of everyone they played, in `services/api/data/replays/cache.sqlite3`. Semi-regular
means 10 to 30 games in the last 150 days, in at least 8 different weeks and against at least 5
people. Run it again to add only new replays, or with `--players 60` to add more players. The graphs
above use the same file.

An analysis then reads the file and never needs Showdown:

```python
from wcd_api.replays.cache import ReplayCache

with ReplayCache() as cache:
    for player in cache.players():
        battles = cache.battles(player)  # from that player's side, oldest first
```

Testing and linting for every package: [`docs/testing.md`](docs/testing.md).
