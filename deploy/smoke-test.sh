#!/usr/bin/env bash
# Build and start the whole back end locally, check it through Caddy, then stop it.
# Needs only Docker with the Compose plugin: no accounts, no real hostname.
#   deploy/smoke-test.sh          # build, check, tear down
#   KEEP_UP=1 deploy/smoke-test.sh  # leave it running afterwards (stop: docker compose -p wcd down)
# Uses ports 8080/8443 unless HTTP_PORT/HTTPS_PORT are set, so it won't clash with a local web server.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
# compose.test.yaml adds the Discord stand-in, so the test can sign a Coach in.
# Extra override files can be added the usual Compose way: COMPOSE_FILE=a.yaml:b.yaml
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml:$here/compose.test.yaml}"
# A throwaway key for the Battle Server's login filter, unless deploy/.env or the caller set one.
export WCD_BATTLE_SERVER_KEY="${WCD_BATTLE_SERVER_KEY:-smoke-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
export WCD_ID_KEY="${WCD_ID_KEY:-smoke-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')}"
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"
source "$here/test-lib.sh"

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
got="$("${compose[@]}" exec -T showdown node -e "
  fetch('http://api:8000/battle-server/admission/nobody',
        { headers: { 'X-WCD-Battle-Server-Key': process.env.WCD_BATTLE_SERVER_KEY } })
    .then(r => r.text()).then(console.log, e => console.log(String(e)))")"
[[ "$got" == *'"admitted":false'* ]] || fail "Battle Server asks the API with its key: got '$got'"
echo "ok: Battle Server asks the API with its key"

# Strangers get no answer at all from the Battle Server (ADR 0011): the connection just closes.
silent() {
  local name="$1" got status=0
  shift
  got="$(curl -sk --max-time 5 -i "$@")" || status=$?
  # 52 empty reply, 56 connection reset, 92 HTTP/2 stream closed. A timeout or an answer fails.
  [[ -z "$got" && "$status" =~ ^(52|56|92)$ ]] || fail "$name: expected no answer, got ($status) '$got'"
  echo "ok: $name"
}
ws=(--http1.1 -H 'Connection: Upgrade' -H 'Upgrade: websocket' -H 'Sec-WebSocket-Version: 13'
  -H 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==')
for path in /showdown /showdown/ /showdown/info /battle-pass/made-up \
  /battle-server/gate /battle-server/admission/anyone; do
  silent "a stranger gets nothing from $path" "$base$path"
done
silent "a stranger gets nothing over HTTP/1.1" --http1.1 "$base/showdown/info"
silent "a stranger gets nothing over plain HTTP" "http://localhost:$HTTP_PORT/showdown/info"
silent "a stranger can't open a WebSocket" "${ws[@]}" "$base/showdown/websocket"

# A signed-in Coach opens it from the site, which sends their browser through /battle-pass/.
sign_in_first_admin "Smoke Test League" smoke-tester
ticket="$(curl -sfk -X POST "$base/me/battle-ticket" -H "authorization: Bearer $session" | json_field ticket)"
check "a Coach's ticket leads to the Showdown client" "https://play.pokemonshowdown.com/~~" \
  -o /dev/null -w '%{redirect_url}' "$base/battle-pass/$ticket"
silent "the ticket works only once" "$base/battle-pass/$ticket"
check "Battle Server info through Caddy" '"websocket":true' "$base/showdown/info"
check "Battle Server WebSocket upgrade through Caddy" "101" -o /dev/null -w '%{http_code}' \
  "${ws[@]}" "$base/showdown/websocket"
# SockJS's fallback when WebSockets are blocked: the POST must reach Showdown, not the API.
check "Battle Server XHR fallback through Caddy" $'o\n|200' -w '|%{http_code}' -X POST "$base/showdown/000/smoketest/xhr"

# The address comes from Caddy, never from the caller: a Coach who claims another address is still
# let in, and someone on another address (another container) still gets nothing.
check "a forged address header changes nothing" '"websocket":true' "$base/showdown/info" \
  -H 'X-WCD-Client-IP: 8.8.8.8'
got="$("${compose[@]}" exec -T fake-discord python -c "
import httpx
def get(path):
    return httpx.Client(verify=False).get(
        'https://caddy' + path, extensions={'sni_hostname': 'localhost'}, headers={'Host': 'localhost'})
print(get('/health').status_code)
try:
    print('answered', get('/showdown/info').status_code)
except httpx.RemoteProtocolError:
    print('silent')")"
[[ "$got" == $'200\nsilent' ]] || fail "another address: got '$got'"
echo "ok: another address gets nothing while a Coach is in"

"${compose[@]}" stop api >/dev/null
silent "nothing leaks while the API is down" "$base/showdown/info"
# Coaches' network addresses stay out of the logs, even in Caddy's error lines from just now.
logs="$("${compose[@]}" logs --no-log-prefix api caddy)"
[[ "$logs" != *'/battle-pass/'*'HTTP/1.1"'* && "$logs" != *'"remote_ip"'* && "$logs" != *'"client_ip"'* ]] ||
  fail "a visitor's address is in the logs"
echo "ok: no visitor addresses in the API's or Caddy's logs"
check "plain HTTP redirects to HTTPS" "308" -o /dev/null -w '%{http_code}' \
  "http://localhost:$HTTP_PORT/health"

echo "All checks passed."
