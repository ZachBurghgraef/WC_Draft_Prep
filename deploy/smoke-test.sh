#!/usr/bin/env bash
# Build and start the whole back end locally, check it through Caddy, then stop it.
# Needs only Docker with the Compose plugin: no accounts, no real hostname.
#   deploy/smoke-test.sh          # build, check, tear down
#   KEEP_UP=1 deploy/smoke-test.sh  # leave it running afterwards (stop: docker compose -f deploy/compose.yaml down)
# Uses ports 8080/8443 unless HTTP_PORT/HTTPS_PORT are set, so it won't clash with a local web server.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
# Extra override files can be added the usual Compose way: COMPOSE_FILE=a.yaml:b.yaml
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml}"
# A throwaway key for the Battle Server's login filter, unless deploy/.env or the caller set one.
export WCD_BATTLE_SERVER_KEY="${WCD_BATTLE_SERVER_KEY:-smoke-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
export WCD_ID_KEY="${WCD_ID_KEY:-smoke-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"

cleanup() {
  if [[ -z "${KEEP_UP:-}" ]]; then "${compose[@]}" down; fi
}
trap cleanup EXIT

"${compose[@]}" up -d --build --wait --wait-timeout 180

fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --tail 50 >&2
  exit 1
}

# Caddy signs localhost with its own local CA here, so skip certificate checks (-k).
check() {
  local name="$1" want="$2"
  shift 2
  local got
  # A WebSocket stays open after its 101, so a timeout (exit 28) still counts as an answer.
  got="$(curl -sk --max-time 5 "$@")" || [[ $? -eq 28 ]] || fail "$name: request failed"
  [[ "$got" == *"$want"* ]] || fail "$name: expected '$want', got '$got'"
  echo "ok: $name"
}

check "API health through Caddy over HTTPS" '"status":"ok"' "$base/health"
check "knowledge graph needs a session" '"signed-out"' "$base/kg/sparql" \
  -H 'content-type: application/json' \
  -d '{"query":"SELECT ?s WHERE { ?s <https://pokemonkg.org/ontology#evolvesTo> ?o } LIMIT 1"}'
check "Caddy keeps the login filter's endpoint private" "404" -o /dev/null -w '%{http_code}' \
  "$base/battle-server/admission/anyone"
got="$("${compose[@]}" exec -T showdown node -e "
  fetch('http://api:8000/battle-server/admission/nobody',
        { headers: { 'X-WCD-Battle-Server-Key': process.env.WCD_BATTLE_SERVER_KEY } })
    .then(r => r.text()).then(console.log, e => console.log(String(e)))")"
[[ "$got" == *'"admitted":false'* ]] || fail "Battle Server asks the API with its key: got '$got'"
echo "ok: Battle Server asks the API with its key"
check "Battle Server info through Caddy" '"websocket":true' "$base/showdown/info"
check "Battle Server WebSocket upgrade through Caddy" "101" -o /dev/null -w '%{http_code}' \
  --http1.1 "$base/showdown/websocket" \
  -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13' \
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ=='
check "plain HTTP redirects to HTTPS" "308" -o /dev/null -w '%{http_code}' \
  "http://localhost:$HTTP_PORT/health"

echo "All checks passed."
