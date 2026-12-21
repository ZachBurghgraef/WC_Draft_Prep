#!/usr/bin/env bash
# Regression test: player data survives restarts and rebuilds
# (.scratch/deployment/issues/01-player-data-survives-restarts.md).
#
# Seeds a League through the real interfaces (admin CLI, an Invite Link claimed through the
# Discord stand-in, a Showdown name linked with its one-time code), then checks that the Coach's
# session, Coach Slot, linked name and used invite are all still there after:
#   1. docker compose restart
#   2. docker compose down, then up (no -v)
#   3. up --build --force-recreate (new containers from freshly built images, as a deploy does)
#   4. a restart of the Docker daemon, standing in for a VM reboot (only with RESTART_DOCKER=1,
#      which needs sudo; CI sets it)
# Removing the api_data volume from compose.yaml turns this red at step 2.
#
#   deploy/player-data-test.sh            # needs Docker with the Compose plugin; tears down after
#   KEEP_UP=1 deploy/player-data-test.sh  # leave it running
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
export COMPOSE_FILE="$here/compose.yaml:$here/compose.test.yaml"
export COMPOSE_PROJECT_NAME="wcd-data-test" # its own volumes, never a real stack's
export WCD_BATTLE_SERVER_KEY="data-test-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"
redirect="https://localhost/auth/discord/callback"

cleanup() {
  if [[ -z "${KEEP_UP:-}" ]]; then "${compose[@]}" down -v >/dev/null 2>&1 || true; fi
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --tail 40 >&2 || true
  exit 1
}

up() { "${compose[@]}" up -d --wait --wait-timeout 180 "$@" >/dev/null; }

# JSON field from stdin, with Python (present on CI runners and most machines).
field() { python3 -c "import json,sys; print(json.load(sys.stdin)$1)"; }

api() { # api METHOD PATH [JSON]
  local args=(-sk --max-time 10 -X "$1" "$base$2" -H "Authorization: Bearer ${session:-}")
  [[ $# -ge 3 ]] && args+=(-H 'content-type: application/json' -d "$3")
  curl "${args[@]}"
}

# What the Battle Server would be told, asked from inside its container with its key.
battle_server() { # battle_server GET|POST PATH [JSON]
  "${compose[@]}" exec -T -e METHOD="$1" -e URL="http://api:8000$2" -e BODY="${3:-}" showdown node -e "
    fetch(process.env.URL, { method: process.env.METHOD,
      headers: { 'X-WCD-Battle-Server-Key': process.env.WCD_BATTLE_SERVER_KEY, 'content-type': 'application/json' },
      body: process.env.METHOD === 'POST' ? process.env.BODY : undefined })
      .then(r => r.text()).then(console.log, e => { console.log(String(e)); process.exit(1); })"
}

echo "Building and starting the stack with the Discord stand-in..."
"${compose[@]}" down -v >/dev/null 2>&1 || true
up --build

# --- Seed --------------------------------------------------------------------------------------
link="$("${compose[@]}" exec -T api python -m wcd_api.access.cli create-league "Data Test League" | grep /invite/)"
invite="${link##*/invite/}"
[[ -n "$invite" ]] || fail "no invite link from the admin CLI"

code="$("${compose[@]}" exec -T -e REDIRECT="$redirect" fake-discord python -c "
import os, httpx
from urllib.parse import parse_qs, urlparse
r = httpx.post('http://127.0.0.1:8099/oauth2/authorize',
               data={'redirect_uri': os.environ['REDIRECT'], 'state': 's', 'username': 'Persist Tester'})
print(parse_qs(urlparse(r.headers['location']).query)['code'][0])")"

session="$(api POST /auth/discord "{\"code\":\"$code\",\"redirect_uri\":\"$redirect\",\"invite\":\"$invite\"}" | field "['session_token']")" \
  || fail "signing in through the invite"
link_code="$(api POST /me/showdown-link '{"name":"Persist Tester"}' | field "['code']")" || fail "asking to link a name"
battle_server POST /battle-server/showdown-link "{\"name\":\"persisttester\",\"code\":\"$link_code\"}" | grep -q '"linked":true' \
  || fail "confirming the Showdown name"

# Everything a Coach depends on, as one comparable snapshot.
snapshot() {
  local me admission invite_status
  me="$(api GET /me | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['display_name'], d['showdown_userid'], [(s['league_name'], s['label'], s['is_admin']) for s in d['slots']])" 2>&1)"
  admission="$(battle_server GET /battle-server/admission/persisttester)"
  invite_status="$(curl -sk --max-time 10 "$base/invites/$invite" | field "['status']" 2>&1)"
  echo "me=$me | admission=$admission | invite=$invite_status"
}

baseline="$(snapshot)"
expected="me=Persist Tester persisttester [('Data Test League', 'Admin', True)] | admission={\"admitted\":true,\"pending\":false} | invite=used"
[[ "$baseline" == "$expected" ]] || fail "seeded data looks wrong: $baseline"
echo "ok: seeded a Coach, their Coach Slot, a used invite, a session and a linked Showdown name"

check() {
  local got
  got="$(snapshot)"
  [[ "$got" == "$baseline" ]] || fail "after $1, player data changed:
  before: $baseline
  after:  $got"
  echo "ok: player data survives $1"
}

"${compose[@]}" restart >/dev/null && up && check "docker compose restart"
"${compose[@]}" down >/dev/null && up && check "down and up"
up --build --force-recreate && check "a rebuild with new containers"

if [[ -n "${RESTART_DOCKER:-}" ]]; then
  sudo systemctl restart docker
  # restart: unless-stopped must bring every container back on its own (no `up` here).
  healthy=""
  for _ in $(seq 60); do
    states="$("${compose[@]}" ps --format '{{.Health}}' 2>/dev/null || true)"
    if [[ "$(grep -c '^healthy$' <<<"$states")" -ge 4 ]]; then healthy=1; break; fi
    sleep 3
  done
  [[ -n "$healthy" ]] || fail "containers didn't come back by themselves after the daemon restart"
  check "a Docker daemon restart (VM reboot)"
else
  echo "skip: Docker daemon restart (set RESTART_DOCKER=1; needs sudo)"
fi

echo "All player data checks passed."
