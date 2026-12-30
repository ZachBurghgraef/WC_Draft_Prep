# Notes for Claude Code sessions

- Read `docs/PLAN.md` first. Work milestone by milestone and keep the plan's checklist current.
- Branch from `dev` and open pull requests against `dev`, not `main`. See `docs/branches.md`.
- Before you finish, run `scripts/verify.sh` (the same checks CI runs; `scripts/verify.sh web|api|showdown` for one part).
- Front end: `apps/web` (Next.js 16, App Router, Tailwind 4). Read `apps/web/AGENTS.md`;
  this Next.js version differs from older docs, so check `node_modules/next/dist/docs/`.
  Verify with `npm run check && npm run build` (lint, types, Prettier, Vitest).
- Colors and shapes come from two swappable themes. Use their names, never stock colors or codes: `docs/themes.md`.
- Back end: `services/api` (FastAPI, rdflib, managed with uv). Verify with
  `uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest`.
- The site's API types are generated: after changing an API route or model, run `npm run api-types`
  in `apps/web` (needs `uv sync` in `services/api`) and never edit `api-schema.d.ts` by hand.
- Battle server overlay: `services/showdown` (planned tests only until M3). Verify with `npm test`.
- Testing conventions, the `GameFormat` seam and where each milestone's planned tests live:
  `docs/testing.md`. Never hard-code a generation; take a `GameFormat`.
- Pokémon data comes from Showdown via `@pkmn/dex` / `@pkmn/data`. Don't hand-copy data
  into the repo; export it (`npm run export-dex`) and build from that.
- Changing a database table needs a migration, because the server holds real accounts: `docs/migrations.md`.
- Knowledge graph terms: reuse `https://pokemonkg.org/ontology#` (prefix `poke:`) where it has
  a term, and add new ones under the `wcd:` namespace in `services/api/src/wcd_api/kg/namespaces.py`.
- Use the vocabulary in `GLOSSARY.md` and respect the decisions in `docs/adr/`.
- Standing league rule from Zach: once a **Match** ends, both players' full **Sets** are common
  knowledge to the whole **League**, revealed or not. Don't ask again or design around hiding them.
- Keep `docs/research-questions.md` current: add any experiment or research question a spec
  leaves open, and close entries with their answer when settled. Raise its standing questions
  whenever that area is revisited, but not ones marked paused (such as player skill in the recommender).
- Reviewing or walking through a PR with Zach, or writing a PR's Evidence section: follow
  `docs/pr-review.md`.

## Agent skills

### Issue tracker

Issues and specs live as local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default triage labels (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
