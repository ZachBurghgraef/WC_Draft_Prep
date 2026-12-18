# Notes for Claude Code sessions

- Read `docs/PLAN.md` first. Work milestone by milestone and keep the plan's checklist current.
- Front end: `apps/web` (Next.js 16, App Router, Tailwind 4). Read `apps/web/AGENTS.md`;
  this Next.js version differs from older docs, so check `node_modules/next/dist/docs/`.
  Verify with `npm run lint && npm run build`.
- Back end: `services/api` (FastAPI, rdflib, managed with uv). Verify with
  `uv run ruff check . && uv run pytest`.
- Pokémon data comes from Showdown via `@pkmn/dex` / `@pkmn/data`. Don't hand-copy data
  into the repo; export it (`npm run export-dex`) and build from that.
- Knowledge graph terms: reuse `https://pokemonkg.org/ontology#` (prefix `poke:`) where it has
  a term, and add new ones under the `wcd:` namespace in `services/api/src/wcd_api/kg/namespaces.py`.
