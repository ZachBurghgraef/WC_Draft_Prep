# Testing and linting

`scripts/verify.sh` is the one entry point: CI calls it, and so should you before a PR.
`scripts/verify.sh` runs everything except the browser tests; `scripts/verify.sh web`, `api`,
`showdown`, `api-types`, `dex-export`, `web-e2e` or `deploy` runs one part. `deploy` needs Docker: it builds
the images and checks the API and Battle Server through Caddy (`deploy/smoke-test.sh`), then
checks that kept data survives restarts and rebuilds (`deploy/restart-test.sh`) and that a lost
server can be restored from a backup (`deploy/backup-test.sh`). A new store of player data gets a
seed and snapshot pair in the restart test. Install dependencies first (`npm ci`,
`uv sync`).

| Package             | Lint and types                                                                                                                                                                                                                              | Tests                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `apps/web`          | `npm run lint` (ESLint with type-aware rules: no floating promises, no `any`, no `@ts-ignore`, no `!` outside tests; rules of our own below), `npm run typecheck` (tsc, with `noUncheckedIndexedAccess`), `npm run format:check` (Prettier) | `npm test` (Vitest), `npm run test:e2e` (Playwright, after `npm run build`)                    |
| `services/api`      | `uv run ruff check .`, `uv run ruff format --check .`, `uv run mypy` (strict)                                                                                                                                                               | `uv run pytest`                                                                                |
| `services/showdown` | (plain JS plugin, no linter yet)                                                                                                                                                                                                            | `npm test` (Vitest; `tests/end-to-end.test.ts` starts the real pinned server with our overlay) |

The browser tests start three servers (`apps/web/playwright.config.ts`): the site, the API on a
throwaway SQLite file, and the Discord stand-in, so they need `uv sync` in `services/api` too. A
`setup` project creates the league and signs its first Admin in; other tests reuse that session.

`npm run check` in `apps/web` runs lint, types, format and unit tests in one go. CI also runs
`npm run export-dex` and builds the knowledge graph from it, so the Node export and the Python
builder can't drift apart.

The site's types for what the API takes and answers are written by the computer, from the API's own
description of itself, into `apps/web/src/lib/access/api-schema.d.ts`. After changing a route or its
models, run `npm run api-types` in `apps/web` and commit that file; then `npm run typecheck` shows
every place on the site that no longer fits. `scripts/verify.sh api-types` fails if the file is out
of date. For this to work:

- Every route the site calls answers with a pydantic model, and says `Literal[...]`, not `str`, when
  only some values are possible.
- The site calls routes by name: `api("GET /seasons/{season_id}", { path: { season_id }, token })`.
- `lib/season/types.ts` and `lib/access/api.ts` only give the models the site's own names. A field
  that an older server doesn't send yet goes in `FromOlderServer` there.
- On a merge conflict in the file, take either side and run `npm run api-types` again.

`services/api/tests/migrations/` checks that schema changes reach a database already in use
(`docs/migrations.md`).

## Rules of our own

Each of these stops a mistake this repo has made. They live in `apps/web/eslint.config.mjs` and
`services/api/pyproject.toml`.

| Rule                                                      | Do this instead                                                                                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| No date in an unnamed time zone (site)                    | `LocalTime`, `localDay` or `localHour` from `src/components/local-time.tsx`, which only run in the reader's browser, or name a `timeZone` |
| `src/lib` can't import from `src/app` or `src/components` | Move what they share into `src/lib`                                                                                                       |
| No stock colors or corners (site)                         | The names in `docs/themes.md`                                                                                                             |
| No `HTTPException` (API)                                  | Raise a `Refused` with a code (`wcd_api/refusals.py`)                                                                                     |

`tests/migrations` also fails if `migrations/LATEST` doesn't name the newest migration, so two
branches can't both take the same number without a Git conflict (`docs/migrations.md`).

To excuse one line, disable the one rule there and say why. Both linters fail on an excuse that is
no longer needed.

## Conventions

- **Test behaviour at a module's public seam**, never internals (core spec, Testing Decisions).
  Fixture data in, behaviour out.
- **Game data comes in through a `GameFormat`.** Code never picks a generation itself; it takes
  a format (`apps/web/src/lib/format`). Tests pass `fakeFormat()` from
  `apps/web/src/test/fake-format.ts`, a handful of species and types, so they don't depend on
  Showdown's full data. Gen 9 6v6 singles (`getFormat()`) is the only real format.
- **Unit tests** sit next to the code as `*.test.ts`. **End-to-end tests** live in
  `apps/web/e2e/` and run against a production build. Set `PLAYWRIGHT_CHROMIUM_PATH` to reuse a
  Chromium that's already installed.
- Python tests live in `services/api/tests/<feature>/`. Shared fixtures are in `tests/`
  (`fixtures_dex.py`).

## Planned tests

Each planned feature already has a test file listing its contract, so a milestone starts by
filling them in (red), then building until they pass.

- TypeScript: `it.todo("…")` (Vitest) and `test.fixme(…)` (Playwright). They show as todo or
  skipped and never fail the run.
- Python: mark the module with `pytestmark = pytest.mark.todo("M2")`. `tests/conftest.py` skips
  marked tests with the milestone as the reason.

When a milestone starts, remove its markers and write the bodies. `grep -rn 'todo("M3")\|(M3)'`
finds everything for a milestone.

| Milestone                 | Where the planned tests are                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1 Access and setup       | Built: `apps/web/src/lib/access/`, `e2e/access.spec.ts`, `services/api/tests/auth/`, `tests/battles/test_login_admission.py`, `tests/league/test_league_setup.py`, `test_past_rules.py` (correcting rules after the **Drafts**)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| M2 Planner and live draft | Built: `apps/web/src/lib/planner/`, `e2e/draft.spec.ts`, what a Pokémon costs and whether a **Coach** may have it (`shared/draft-rules.json`, run by `apps/web/src/lib/season/draft-rules.test.ts` and `services/api/tests/league/test_shared_draft_rules.py`), `services/api/tests/league/test_draft_engine.py` (the rules), `test_draft_room.py` (the clock and the API)                                                                                                                                                                                                                                                                                                                                                                                                                       |
| M3 Battle server          | Built: `services/showdown/tests/`, `services/api/tests/battles/`, and what the two say to each other (`shared/battle-server-api.json`, run by `services/showdown/tests/league-api.test.ts` and `services/api/tests/battles/test_battle_server_api.py`). Planned: `e2e/milestones.spec.ts` (iframe), `tests/jobs/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| M4 Scheduling and results | `services/api/tests/league/` (schedule, match scheduler, standings), `e2e/milestones.spec.ts`. Built: who is on a **Roster** each week (`test_coach_roster.py`), free agency (`test_free_agency.py`, `apps/web/src/lib/season/trades.test.ts`, the search filters in `mon-search.test.ts`, the end of `e2e/draft.spec.ts`), agreeing times, **Postponements**, **Availability** and **No-shows** (`test_match_scheduler.py`, `apps/web/src/lib/season/availability.test.ts`, `e2e/schedule.spec.ts`), entering the **Schedule**, **Forfeits** and corrections (`test_schedule.py`, `apps/web/src/lib/season/schedule-draft.test.ts`, `e2e/schedule.spec.ts`), reading the **Schedule** and standings (`test_schedule_pages.py`, `test_standings.py`, `apps/web/src/lib/season/schedule.test.ts`) |
| M5 Prep sheet             | `apps/web/src/lib/prep/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| M6 Spectating and replays | Built: stats (`services/api/tests/replays/`, `tests/battles/test_replay_import.py`, `apps/web/src/lib/season/stats.test.ts`), 1v1s and moves like Iron Defense (`apps/web/src/lib/one-on-one/`), watching a **Battle** again (`apps/web/src/lib/season/replay.test.ts`, `e2e/replay.spec.ts`). Planned: `apps/web/src/lib/live-calc/`, `e2e/milestones.spec.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| M7 Recommender            | `services/api/tests/recommender/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| M8 CPU sparring           | `services/api/tests/sparring/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| M9 Win bar                | `apps/web/src/lib/win-bar/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| M10 Graph explorer        | `services/api/tests/kg/test_explorer_queries.py`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

Saved prep is planned in `services/api/tests/prep/`, and **Events** and History in `services/api/tests/home/`.
`services/api/tests/test_skeleton.py` lists every API route that isn't built yet. Building one means
taking it off that list. It also fails if a new table points at a **Coach Slot** without saying what
happens to its rows when the Coach leaves (ADR 0013).

`services/api/tests/auth/test_who_may_use_each_route.py` asks every API route as nobody, someone from
another **League**, a **Coach** and the **Battle Server**, so a new route is covered as soon as it exists.
A route says who may use it with a type from `wcd_api/membership.py` (`InLeague`, `InSeason`, `InPool`,
`LeagueAdmin` and so on). A refusal is a `Refused` (`wcd_api/refusals.py`): raise it anywhere, catch it nowhere.

Learn isn't a milestone. `apps/web/src/lib/learn/lessons.test.ts` plays every option of every lesson over
60 random seeds and checks its claims (who faints, who moves first, damage ranges), so a Showdown
update can't leave a wrong lesson behind. `e2e/learn.spec.ts` replaces Showdown's scripts with a stub, and so does `e2e/replay.spec.ts`.

League logic (draft engine, schedule, standings, free agency) is in the Python API,
since the Battle Server already asks the API for Rosters (decision of 2026-12-20). Move the
files if that changes.
