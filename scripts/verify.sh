#!/usr/bin/env bash
# One entry point for "is this change good?", shared by CI, CLAUDE.md and local hooks.
# Usage: scripts/verify.sh [web|web-e2e|api|api-types|dex-export|showdown|deploy|all]
#   (default: all but web-e2e and deploy)
# Assumes dependencies are installed (npm ci / uv sync).
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

web() {
  cd "$root/apps/web"
  npm run lint
  npm run typecheck
  npm run format:check
  npm test
  npm run build
}

web_e2e() {
  cd "$root/apps/web"
  npm run build
  npm run test:e2e
}

api() {
  cd "$root/services/api"
  uv run ruff check .
  uv run ruff format --check .
  uv run mypy
  uv run pytest
}

# The Node export and the Python graph builder must agree on dex.json's shape, and the default Tier
# List must match the Pokémon in it.
dex_export() {
  cd "$root/apps/web" && npm run export-dex
  cd "$root/services/api" && uv run python -m wcd_api.kg.build
  uv run pytest tests/league/test_shipped_tier_list.py
}

# The site's types for the API's answers must be the ones the API describes now. A fresh copy is
# left in place when they aren't, so there's nothing more to run.
api_types() {
  cd "$root/apps/web"
  local saved fresh=src/lib/access/api-schema.d.ts
  saved="$(mktemp)"
  cp "$fresh" "$saved"
  npm run api-types
  if ! diff -u "$saved" "$fresh"; then
    echo "The API's answers changed. Fix what the type check finds, then commit $fresh" >&2
    echo "(written by 'npm run api-types' in apps/web)." >&2
    return 1
  fi
}

showdown() {
  cd "$root/services/showdown"
  npm test
}

# Builds the Docker images, checks the whole back end through Caddy, then checks that what it
# keeps survives restarts and can be restored from a backup, then tests the VM setup script in a
# clean Ubuntu. Needs Docker.
deploy() {
  "$root/deploy/smoke-test.sh"
  "$root/deploy/restart-test.sh"
  "$root/deploy/backup-test.sh"
  "$root/deploy/setup-vm-test.sh"
}

case "${1:-all}" in
  web) web ;;
  web-e2e) web_e2e ;;
  api) api ;;
  api-types) api_types ;;
  dex-export) dex_export ;;
  showdown) showdown ;;
  deploy) deploy ;;
  all) (web) && (api) && (api_types) && (dex_export) && (showdown) ;;
  *) echo "Unknown target: $1" >&2; exit 2 ;;
esac
