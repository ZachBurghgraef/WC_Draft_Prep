# Shared by smoke-test.sh, restart-test.sh and backup-test.sh. Expects `compose` and `base` to be
# set, and compose.test.yaml (the Discord stand-in) to be loaded.

json_field() { python3 -c 'import json, sys; print(json.load(sys.stdin)[sys.argv[1]])' "$1"; }

redirect="https://localhost/auth/discord/callback"

# discord_code USERNAME: the Discord stand-in's consent form, posted directly; its redirect carries
# the code.
discord_code() {
  "${compose[@]}" exec -T fake-discord python -c "
import httpx, urllib.parse as u
r = httpx.post('http://127.0.0.1:8099/oauth2/authorize',
               data={'redirect_uri': '$redirect', 'state': 's', 'username': '$1'})
print(u.parse_qs(u.urlsplit(r.headers['location']).query)['code'][0])"
}

# sign_in_again USERNAME: prints a new session for someone who already has an account.
sign_in_again() {
  local code
  code="$(discord_code "$1")"
  curl -sfk "$base/auth/discord" -H 'content-type: application/json' \
    -d "{\"code\":\"$code\",\"redirect_uri\":\"$redirect\"}" | json_field session_token
}

# sign_in_first_admin LEAGUE USERNAME: creates a League and claims its Admin slot through the real
# sign-in path. Sets `invite` (now used) and `session`.
sign_in_first_admin() {
  local out code
  out="$("${compose[@]}" exec -T api python -m wcd_api.access.cli create-league "$1")"
  invite="$(sed -n 's|.*/invite/||p' <<<"$out")"
  [[ -n "$invite" ]] || { echo "no invite link in: $out" >&2; return 1; }
  code="$(discord_code "$2")"
  session="$(curl -sfk "$base/auth/discord" -H 'content-type: application/json' \
    -d "{\"code\":\"$code\",\"redirect_uri\":\"$redirect\",\"invite\":\"$invite\"}" | json_field session_token)"
}
