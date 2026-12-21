Type: task
Status: in progress (player data part in PR 13: `deploy/player-data-test.sh`)

# Regression test: player data survives restarts and rebuilds

## Why

Raised by Zach in the review of PR 11 (2026-12-21). The smoke test (`deploy/smoke-test.sh`) checks
that a fresh stack works, then deletes it. Nothing checks that what's stored about players is
still there after the stack restarts, or after a rebuild with new code, which is what every
deploy does. A missing or misplaced volume would wipe the league silently, and we'd only find
out when **Coaches** can't sign in.

## What counts as player data

Everything the stack keeps about players, by where it lives once PR 13 is in:

| Data | Where |
| --- | --- |
| **Coach Slots**, **Invite Links**, Coach accounts, sessions, linked Showdown names | API database (`api_data` volume; SQLite now, Postgres later) |
| Battle logs (and later the **Full Log** and **Spectator View** recordings) | `showdown_logs` volume |
| HTTPS certificates (not player data, but losing them breaks sign-in for everyone) | `caddy_data` volume |

Add any new store of player data to this table, and to the test, when it lands (Postgres, the
recording plugin, battle stats).

## The test

Add it to `deploy/smoke-test.sh` (or a sibling script that `scripts/verify.sh deploy` also runs),
so CI runs it on the Arm runner like the rest.

1. Start the stack and seed data through the real interfaces: create a Coach Slot and Invite
   Link, claim it as a Coach through the local Discord stand-in, link a Showdown name, keep the
   session cookie. Play or fake one battle so a log file exists.
2. Record what was written: the API's view of the slot, account and link, a checksum of the
   battle log, and the certificate's fingerprint.
3. For each of these, then check step 2 again:
   - `docker compose restart`
   - `docker compose down` then `up` (no `-v`)
   - `docker compose up -d --build` after a code change (force a rebuild, for example with a
     build argument, so new images replace the old)
   - a restart of the Docker daemon, standing in for a VM reboot (containers come back on their
     own through `restart: unless-stopped`)
4. After each: the same Coach is signed in with the old session, the slot is still claimed, the
   Showdown name is still linked and the battle server still admits it, the battle log is
   unchanged, and Caddy didn't issue a new certificate.

## Acceptance

- [ ] The test fails if any of the volumes above is removed from `deploy/compose.yaml` (check by
  removing each once by hand and seeing it go red).
- [ ] It runs in CI and in `scripts/verify.sh deploy`.
- [ ] `deploy/README.md` says what the test covers.

## Comments

- 2026-12-21 (PR 13): `deploy/player-data-test.sh` covers the API database part: it seeds a
  Coach Slot, a used Invite Link, a Coach account and session (signed in through the Discord
  stand-in in `deploy/compose.test.yaml`) and a Showdown name linked with its one-time code, then
  checks all of it after `restart`, `down`/`up`, `up --build --force-recreate` and (in CI, with
  `RESTART_DOCKER=1`) a Docker daemon restart. `scripts/verify.sh deploy` runs it after the smoke
  test. Battle logs and certificates are covered by PR 11's restart test.
