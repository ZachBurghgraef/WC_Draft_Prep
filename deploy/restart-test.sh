#!/usr/bin/env bash
# Regression test: what the stack keeps survives restarts, re-creates and a Docker restart.
# Issue: .scratch/deployment/issues/01-player-data-survives-restarts.md
#   deploy/restart-test.sh
# Needs Docker with the Compose plugin, openssl and python3. It adds deploy/compose.test.yaml
# (the Discord stand-in) so it can sign a Coach in through the real sign-in path. The Docker daemon restart (standing in for a
# VM reboot) runs `sudo systemctl restart docker` when that works without a password, as on CI;
# set DOCKER_RESTART_CMD to another command, or to "skip" to leave that step out.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml:$here/compose.test.yaml}"
# Compose needs a key; a throwaway one is fine for a test stack.
export WCD_BATTLE_SERVER_KEY="${WCD_BATTLE_SERVER_KEY:-restart-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
export WCD_ID_KEY="${WCD_ID_KEY:-restart-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"
source "$here/test-lib.sh"

fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --tail 30 >&2 || true
  exit 1
}

# ---------------------------------------------------------------------------------------------
# Kept stores. Each has seed_<name> (write something through the service) and snapshot_<name>
# (print what should never change). To cover a new store, add a pair and its name to STORES.
# ---------------------------------------------------------------------------------------------
STORES=(account_data season_data battle_logs certificates)
token="restart-test-$(date +%s)-$RANDOM"

# The API's database (api_data volume): Leagues, Coach Slots, Coaches, Invite Links, sessions
# and linked Showdown names. Losing it signs everyone out and frees every slot.
session="" invite=""
battle_server() { # METHOD PATH [JSON]: asks the API as the Battle Server, over the Compose network.
  "${compose[@]}" exec -T -e M="$1" -e P="$2" -e B="${3:-}" showdown node -e "
    fetch('http://api:8000' + process.env.P, { method: process.env.M, body: process.env.B || undefined,
      headers: { 'X-WCD-Battle-Server-Key': process.env.WCD_BATTLE_SERVER_KEY,
                 'Content-Type': 'application/json' } })
      .then(r => r.text()).then(console.log, e => { console.log(String(e)); process.exit(1); })"
}
seed_account_data() {
  local link
  sign_in_first_admin "Restart Test League" persist-tester
  link="$(curl -sfk "$base/me/showdown-link" -H "authorization: Bearer $session" \
    -H 'content-type: application/json' -d '{"name":"Persist Tester"}' | json_field code)"
  battle_server POST /battle-server/showdown-link "{\"name\":\"Persist Tester\",\"code\":\"$link\"}"
}
snapshot_account_data() {
  # The session from before still signs in, and shows the same Coach, slot and linked name.
  curl -sfk "$base/me" -H "authorization: Bearer $session"
  echo
  curl -sfk "$base/invites/$invite" # still used, so it can't claim the slot again
  echo
  battle_server GET /battle-server/admission/persisttester # {"admitted":true,...}
}

# Seasons, Tier Lists and Drafts (the same database). Uses the Admin that account_data signed in.
season_api() { # METHOD PATH [JSON]
  curl -sfk -X "$1" "$base$2" -H "authorization: Bearer $session" \
    -H 'content-type: application/json' ${3:+-d "$3"}
}
seed_season_data() {
  local league season slot
  league="$(season_api GET /me | python3 -c 'import json, sys; print(json.load(sys.stdin)["slots"][0]["league_id"])')"
  season="$(season_api POST "/admin/leagues/$league/seasons" '{"name":"Restart Season"}')"
  slot="$(json_field my_slot_id <<<"$season")"
  season_api PUT /admin/pools/1/order "{\"slot_ids\":[$slot]}" >/dev/null # a new Season's Pool is empty
  season_api POST /admin/seasons/1/tier-list/import '{"text":"Garchomp, 19\nPikachu, 1\nCorviknight, 12\nToxapex, 9\nRotom, 3\nAzumarill, 10\nGengar, 9\nBlissey, 8"}' >/dev/null
  season_api POST /admin/pools/1/draft/start >/dev/null
  season_api POST /pools/1/draft/picks '{"species_id":"garchomp"}'
  season_api POST /admin/pools/1/draft/pause # so the timer doesn't move while we compare
}
snapshot_season_data() {
  season_api GET /pools/1/draft
  echo
}

# Showdown's logs/ (showdown_logs volume): battle logs, and later the recordings.
seed_battle_logs() {
  "${compose[@]}" exec -T showdown sh -c "echo '$token' > logs/restart-test-marker.txt"
}
snapshot_battle_logs() {
  "${compose[@]}" exec -T showdown cat logs/restart-test-marker.txt
}

# Caddy's certificates (caddy_data volume). Losing them means new certificates on every
# deploy, and Let's Encrypt's rate limits on the real hostname.
seed_certificates() { :; } # Caddy issues one at start.
snapshot_certificates() {
  local tries
  for tries in 1 2 3 4 5 6 7 8 9 10; do # Caddy can take a few seconds to issue the first one.
    openssl s_client -connect "localhost:$HTTPS_PORT" -servername localhost </dev/null 2>/dev/null |
      openssl x509 -noout -fingerprint -sha256 2>/dev/null && return 0
    sleep 2
  done
  return 1
}

snapshot_all() {
  local store
  for store in "${STORES[@]}"; do
    echo "== $store"
    "snapshot_$store" || echo "(could not read)"
  done
}

# Waits for the services to come back by themselves, without `up`, so a missing restart
# policy shows up as a failure.
wait_healthy() {
  local deadline=$((SECONDS + 180)) id state
  while ((SECONDS < deadline)); do
    local ready=1
    for svc in api showdown caddy; do
      id="$("${compose[@]}" ps -q "$svc" 2>/dev/null || true)"
      state="$( [[ -n "$id" ]] && docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$id" 2>/dev/null || echo missing)"
      [[ "$state" == healthy || ( "$svc" == caddy && "$state" == running ) ]] || ready=0
    done
    ((ready)) && curl -sk --max-time 5 "$base/health" >/dev/null && return 0
    sleep 3
  done
  fail "services did not come back on their own"
}

restart_daemon() {
  local cmd="${DOCKER_RESTART_CMD:-}"
  if [[ -z "$cmd" ]]; then
    if command -v systemctl >/dev/null && sudo -n true 2>/dev/null; then
      cmd="sudo systemctl restart docker"
    else
      cmd=skip
    fi
  fi
  if [[ "$cmd" == skip ]]; then
    echo "skipped: Docker daemon restart (set DOCKER_RESTART_CMD to run it)"
    return 1
  fi
  eval "$cmd"
}

trap '"${compose[@]}" down' EXIT

# Start from nothing, so stores left over from an earlier run can't hide a loss.
"${compose[@]}" down -v --remove-orphans
"${compose[@]}" up -d --build --wait --wait-timeout 180
for store in "${STORES[@]}"; do "seed_$store"; done
before="$(snapshot_all)"
echo "$before"
[[ "$before" != *"(could not read)"* ]] || fail "could not read the seeded data"
for want in '"species_id":"garchomp"' '"showdown_userid":"persisttester"' '"status":"used"' '"admitted":true'; do
  [[ "$before" == *"$want"* ]] || fail "seeded account data is missing $want"
done

check_same() {
  local after
  after="$(snapshot_all)"
  if [[ "$after" != "$before" ]]; then
    diff <(echo "$before") <(echo "$after") >&2 || true
    fail "kept data changed after: $1"
  fi
  echo "ok: kept data survives $1"
}

"${compose[@]}" restart
wait_healthy
check_same "docker compose restart"

"${compose[@]}" down
"${compose[@]}" up -d --wait --wait-timeout 180
check_same "docker compose down, then up"

# What a deploy does: rebuild, and replace every container even if its image didn't change.
"${compose[@]}" up -d --build --force-recreate --wait --wait-timeout 180
check_same "a rebuild that replaces every container"

if restart_daemon; then
  wait_healthy
  check_same "a Docker daemon restart (as after a VM reboot)"
fi

# The plain copy in deploy/README.md, "If backups aren't on yet": the same commands.
copy="$(mktemp)"
"${compose[@]}" stop api
"${compose[@]}" run --rm --no-deps -T api cat /var/lib/wcd/wcd.sqlite3 >"$copy" </dev/null
"${compose[@]}" start api
wait_healthy
check_same "taking a plain copy of the database"
season_api POST /admin/pools/1/draft/undo
[[ "$(snapshot_all)" != "$before" ]] || fail "undoing the pick changed nothing, so this proves nothing"
"${compose[@]}" down
"${compose[@]}" run --rm --no-deps -T api \
  sh -c 'cd /var/lib/wcd && rm -f wcd.sqlite3-journal wcd.sqlite3-wal wcd.sqlite3-shm && cat > wcd.sqlite3' <"$copy"
rm -f "$copy"
"${compose[@]}" up -d --wait --wait-timeout 180
check_same "putting a plain copy back"

echo "All restart checks passed."
