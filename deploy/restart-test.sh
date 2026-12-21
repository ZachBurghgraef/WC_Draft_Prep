#!/usr/bin/env bash
# Regression test: what the stack keeps survives restarts, re-creates and a Docker restart.
# Issue: .scratch/deployment/issues/01-player-data-survives-restarts.md
#   deploy/restart-test.sh
# Needs Docker with the Compose plugin and openssl. The Docker daemon restart (standing in for a
# VM reboot) runs `sudo systemctl restart docker` when that works without a password, as on CI;
# set DOCKER_RESTART_CMD to another command, or to "skip" to leave that step out.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml}"
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"

fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --tail 30 >&2 || true
  exit 1
}

# ---------------------------------------------------------------------------------------------
# Kept stores. Each has seed_<name> (write something through the service) and snapshot_<name>
# (print what should never change). To cover a new store, add a pair and its name to STORES.
# ---------------------------------------------------------------------------------------------
STORES=(battle_logs certificates)
token="restart-test-$(date +%s)-$RANDOM"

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

echo "All restart checks passed."
