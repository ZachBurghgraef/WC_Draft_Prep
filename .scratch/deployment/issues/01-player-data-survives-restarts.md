Type: task
Status: done (battle logs and certificates in PR 11, account data in PR 13)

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
| Finished **Matches** (logs, **Sets**, stats) | API database |
| Finished **Matches** the API doesn't have yet, chat logs | `showdown_logs` volume |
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

### 2026-12-21: first part built in PR 11 (Zach asked to add it there)

`deploy/restart-test.sh` covers the two stores PR 11 has: Showdown's `logs/` (a marker file
written inside the container) and Caddy's certificate (the served certificate's fingerprint).
It runs all four scenarios; the Docker daemon restart runs on CI and is skipped locally unless
`DOCKER_RESTART_CMD` is set. `scripts/verify.sh deploy` runs it after the smoke test.

Checked red by hand: with Showdown's volume removed, or Caddy's data volume removed, the test
fails at "down, then up". (A plain `restart` keeps a container's own files, so only the later
scenarios catch a missing volume.)

Left for PR 13: add a `seed_`/`snapshot_` pair for the API database (Coach Slot, Invite Link,
account, session still valid, linked Showdown name still admitted) and its name to `STORES`.

### 2026-12-21: account data added in PR 13

`deploy/restart-test.sh` gained an `account_data` store. Its seed signs a Coach in through the
real path (admin CLI invite, the Discord stand-in from `deploy/compose.test.yaml`, a Showdown name
linked with its one-time code); its snapshot reads back the Coach with their old session, their
Coach Slot, the linked name the Battle Server still admits, and the invite still marked used.
