#!/usr/bin/env bash
# The backup drill: lose the server, build a new one, put the newest copy back, and check that the
# same people can still sign in. Uses the real services and commands, with stand-ins for Discord and
# Oracle's storage. Needs Docker with the Compose plugin and python3.
#   deploy/backup-test.sh
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

export SITE_ADDRESS="${SITE_ADDRESS:-localhost}"
export HTTP_PORT="${HTTP_PORT:-8080}"
export HTTPS_PORT="${HTTPS_PORT:-8443}"
export COMPOSE_FILE="${COMPOSE_FILE:-$here/compose.yaml:$here/compose.test.yaml}"
export COMPOSE_PROJECT_NAME="${COMPOSE_PROJECT_NAME:-wcd}"
export WCD_BATTLE_SERVER_KEY="backup-test-key"
WCD_ID_KEY="drill-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
export WCD_ID_KEY
compose=(docker compose)
base="https://localhost:$HTTPS_PORT"
source "$here/test-lib.sh"

fail() {
  echo "FAIL: $*" >&2
  "${compose[@]}" logs --tail 30 >&2 || true
  exit 1
}
ok() { echo "ok: $1"; }
owner() { # The bucket owner's view, which the server doesn't have.
  "${compose[@]}" exec -T fake-bucket python -c \
    "import sys, httpx; sys.stdout.write(httpx.get('http://127.0.0.1:8098/owner').text)"
}
copies() { owner | python3 -c 'import json, sys; print(len(json.load(sys.stdin)))'; }
newest() { owner | python3 -c 'import json, sys; print("http://fake-bucket:8098/owner/" + json.load(sys.stdin)[-1])'; }
start() { "${compose[@]}" up -d --wait --wait-timeout 180 "$@"; }

trap '"${compose[@]}" down -v' EXIT
"${compose[@]}" down -v --remove-orphans
"${compose[@]}" build

keys="$("${compose[@]}" run --rm --no-deps -T backup python -m wcd_api.backup new-key)"
private_key="$(grep -o 'AGE-SECRET-KEY-1[A-Z0-9]*' <<<"$keys")"
WCD_BACKUP_PUBLIC_KEY="$(sed -n 's/.*WCD_BACKUP_PUBLIC_KEY=//p' <<<"$keys")"
export WCD_BACKUP_PUBLIC_KEY WCD_BACKUP_URL="http://fake-bucket:8098/p/write-only/o/"

start fake-bucket
start
[[ "$(copies)" == 0 ]] || fail "sent a copy of an empty server"
sign_in_first_admin "Drill League" drill-admin
coach="$(curl -sfk "$base/me" -H "authorization: Bearer $session")"
"${compose[@]}" exec -T backup python -m wcd_api.backup now
[[ "$(copies)" == 1 ]] || fail "no copy arrived"
ok "a copy of the running server arrives"

"$here/restore.sh" --check "$(newest)" <<<"$private_key" || fail "the copy can't be read"
[[ "$(curl -sfk "$base/me" -H "authorization: Bearer $session")" == "$coach" ]] || fail "--check changed something"
ok "checking a copy changes nothing"

# Lose the server: every container and volume but the bucket's.
"${compose[@]}" rm -sfv caddy api backup showdown fake-discord
docker volume rm "${COMPOSE_PROJECT_NAME}_api_data" >/dev/null
start
[[ "$(curl -sk -o /dev/null -w '%{http_code}' "$base/me" -H "authorization: Bearer $session")" == 401 ]] ||
  fail "the data wasn't lost, so this proves nothing"
[[ "$(copies)" == 1 ]] || fail "the empty new server sent a copy over the good one"
ok "the new server starts empty and leaves the good copy alone"

"$here/restore.sh" "$(newest)" <<<"$private_key" || fail "restore failed"
again="$(sign_in_again drill-admin)" || fail "the coach can't sign in without an invite"
[[ "$(curl -sfk "$base/me" -H "authorization: Bearer $again")" == "$coach" ]] || fail "the coach or their slot changed"
ok "after a restore the same coach signs in, without an invite, to the same slot"

# A wrong WCD_ID_KEY is the likeliest mistake on a new server. The site must come back either way.
if refused="$(WCD_ID_KEY=wrong "$here/restore.sh" "$(newest)" <<<"$private_key" 2>&1)"; then
  fail "restored a copy that doesn't match WCD_ID_KEY"
fi
[[ "$refused" == *"different WCD_ID_KEY"* ]] || fail "refused for another reason: $refused"
start
curl -sfk "$base/me" -H "authorization: Bearer $again" >/dev/null || fail "a refused restore broke the site"
ok "a copy for another WCD_ID_KEY is refused and nothing is lost"

echo "Backup drill passed."
