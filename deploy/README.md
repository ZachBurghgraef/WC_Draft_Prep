# deploy/

The back end on one machine (ADR 0005): **Caddy** terminates HTTPS and forwards to the **API**
(`services/api`) and the **Battle Server** (`services/showdown`). The website itself runs on
Vercel, not here. The full setup steps are in `docs/deployment-checklist.md`.

| File | What it is |
| --- | --- |
| `compose.yaml` | The four services (Caddy, API, Battle Server, backups), their volumes (league data, Showdown logs, certificates) and restart policy. |
| `Caddyfile` | HTTPS for `SITE_ADDRESS`; `/showdown/*` goes to Showdown (WebSockets included) for networks a Coach opened it from, everything else to the API. |
| `.env.example` | Every setting, with no secrets. Copy to `deploy/.env` (gitignored). |
| `smoke-test.sh` | Builds and starts the stack locally, checks it through Caddy, stops it. |
| `restart-test.sh` | Checks that kept data survives a restart, `down`/`up`, a rebuild and a Docker restart: Coach accounts, slots, invites, sessions and linked Showdown names (API database), Showdown's logs and Caddy's certificates. |
| `backup-test.sh` | The backup drill: loses the server, restores the newest copy, and checks the same Coach can sign in. |
| `restore.sh` | Puts a backup back, or with `--check` only checks that it could be. |
| `test-lib.sh` | What the three tests share: signing a Coach in. |
| `compose.test.yaml` | Test-only: adds stand-ins for Discord and the backup storage, and accepts local addresses. Never use it on the VM. |
| `setup-vm.sh` | One-time setup of the VM: Docker, firewall, security updates, `deploy` user. Starts nothing. |
| `setup-vm-test.sh` | Runs `setup-vm.sh` twice in a clean Ubuntu container and checks the result. |

```
browser / Showdown client ──HTTPS──▶ caddy :443 ──┬── /showdown/* ──▶ showdown:8000 (if the API says this network may)
                                                  └── everything else ──▶ api:8000
```

Only Caddy publishes ports. The API and the Battle Server are reachable only on the Compose
network.

## Try it locally

Needs Docker with the Compose plugin. No accounts and no hostname.

```sh
deploy/smoke-test.sh            # build, check, tear down
deploy/restart-test.sh          # kept data survives restarts
deploy/backup-test.sh           # a lost server can be restored (scripts/verify.sh deploy runs all)
KEEP_UP=1 deploy/smoke-test.sh  # same, but leave it running
```

The smoke test uses ports 8080 and 8443. With it running, open
`https://localhost:8443/health`, or `https://localhost:8443/docs` if you started it with
`WCD_API_DOCS=1`. The browser warns about the
certificate, because in local mode Caddy signs `localhost` with its own CA. To trust that CA
instead: `docker compose -f deploy/compose.yaml exec caddy caddy trust` (or copy
`/data/caddy/pki/authorities/local/root.crt` out of the container).

Stop it with `docker compose -f deploy/compose.yaml down`. Add `-v` to also delete the volumes
(Showdown's logs and Caddy's certificates).

To run it by hand instead, with your own ports or hostname:

```sh
cp deploy/.env.example deploy/.env   # then edit
docker compose -f deploy/compose.yaml up -d --build
```

## Modes

`SITE_ADDRESS` in `deploy/.env` picks how Caddy serves HTTPS:

| `SITE_ADDRESS` | Use | Certificate |
| --- | --- | --- |
| `localhost` (default) | Local testing | Caddy's own local CA (browsers warn) |
| `http://localhost` | Local, no TLS at all | None |
| `wcd-league.duckdns.org` (your name) | The VM | Let's Encrypt, issued and renewed automatically |

For a real hostname, the name must already point at the machine and ports 80 and 443 must be
open (`docs/deployment-checklist.md`, sections 2 and 3), or Let's Encrypt can't issue the
certificate. Keep the `caddy_data` volume: it holds the certificates, and re-issuing them on
every rebuild hits Let's Encrypt's rate limits.

## Set up the VM

On a fresh Ubuntu 24.04 VM, signed in as `ubuntu`:

```sh
curl -fsSLO https://raw.githubusercontent.com/ZachBurghgraef/WC_Draft_Prep/main/deploy/setup-vm.sh
sudo bash setup-vm.sh
```

It's safe to run again. Security updates install on their own, except Docker's: updating Docker
restarts it and ends live **Battles**, so update it by hand between **Matches** (the command is
in the script). The VM never reboots on its own either; `/var/run/reboot-required` appears when
an update needs one.

## Access (ADR 0007)

The Battle Server runs the roster login filter (`services/showdown/chat-plugins/`): a login is
admitted only if its registered Showdown name is linked to a Coach who holds a Coach Slot. The
filter asks the API at `http://api:8000/battle-server/admission/<name>` (and passes on
`/leaguelink` codes to `/battle-server/showdown-link`) with `WCD_BATTLE_SERVER_KEY`; Caddy drops
`/battle-server/*` requests from outside. Every API route except
`/health`, sign-in and invite previews needs a session.

Strangers get no reply from `/showdown/` (ADR 0011): Caddy asks `/battle-server/gate` first and
closes the connection unless a signed-in Coach opened the battle server from that network with the
site's "Open the battle server" button. So opening the address directly looks broken, even for you:
go through the site. `WCD_ALLOW_PRIVATE_CLIENTS` (set by `compose.test.yaml`) lets that work from
`localhost`; never set it on the VM.

Set `WCD_BATTLE_SERVER_KEY` and `WCD_ID_KEY` in `deploy/.env` (`openssl rand -hex 32` for each);
Compose refuses to start without them. `WCD_ID_KEY` scrambles Discord IDs (ADR 0013): keep a copy
away from the database's backups, because without it every coach needs a new invite. Make the
first Admin from the API container:

```sh
docker compose -f deploy/compose.yaml exec api python -m wcd_api.access.cli create-league "WC Draft League"
```

It prints a one-time Invite Link for the Admin slot. Open it and sign in with Discord.

## Backups

The `backup` service sends encrypted copies of the league's database to a private Oracle bucket:
within 10 minutes of a change, and once a day. Why it works this way, and what's left out:
ADR 0014. It's off until it's set up.

### Set up, once

In [Oracle's console](https://cloud.oracle.com), under Storage, Buckets:

1. Create a bucket called `wcd-backups`. Keep the defaults: private, Standard, versioning off.
2. In the bucket, open Policies, then **Lifecycle policy rules**, and create a rule: target
   Objects, action **Delete**, **30** days, enabled. If Oracle warns that a policy is missing, let
   it create the policy; without it nothing is ever deleted.
3. In the bucket, open Management, then **Pre-authenticated requests**, and create one: target
   **Bucket**, access **Permit object writes**, object listing off, expiration a few years away
   (the default is one week). Copy the address it shows; it's shown once. When it expires, backups
   stop, so put the date in your calendar.

On the VM, as `deploy`, in the repo:

```sh
docker compose -f deploy/compose.yaml build backup
docker compose -f deploy/compose.yaml run --rm --no-deps backup python -m wcd_api.backup new-key
```

4. Save the private key (`AGE-SECRET-KEY-1...`) in your password manager. Don't put it on the VM.
5. In `deploy/.env`, set `WCD_BACKUP_PUBLIC_KEY` to the `age1...` line and `WCD_BACKUP_URL` to the
   address from step 3.
6. Start it and send the first copy:

```sh
docker compose -f deploy/compose.yaml up -d --wait backup
docker compose -f deploy/compose.yaml exec backup python -m wcd_api.backup now
```

7. Check that copy as below. Until that has worked once, you don't have a backup.

### Check a copy

In the bucket, find the newest object (the names start with the time, in UTC), open its menu and
create a pre-authenticated request for it: **Permit object reads**, expiring today. Then on the VM:

```sh
deploy/restore.sh --check "<address of the copy>"
```

It asks for the private key, says when the copy is from and how many accounts it holds, and changes
nothing. Do this before each **Season**. `docker compose -f deploy/compose.yaml ps` shows `backup`
as unhealthy when the last try failed; `... logs backup` says why.

### Before a deploy that changes the database

```sh
docker compose -f deploy/compose.yaml exec backup python -m wcd_api.backup now
```

#### If backups aren't on yet

The first update that changes the database also brings the backups, so the command above isn't there
to run. Take a plain copy instead. It isn't encrypted and stays on the VM, so it helps with a bad
update, not a lost server.

1. **Before** `git pull`, on the VM as `deploy`, in the repo. The site is down for a few seconds.

   ```sh
   git rev-parse --short HEAD   # write this down: it's the version to go back to
   docker compose -f deploy/compose.yaml stop api
   (umask 077; docker compose -f deploy/compose.yaml run --rm --no-deps -T api \
     cat /var/lib/wcd/wcd.sqlite3 > ~/league-before-update.sqlite3)
   docker compose -f deploy/compose.yaml start api
   ```

2. Check the copy. This should print `ok` and how many people have an account. If it doesn't, stop
   here and don't update.

   ```sh
   python3 -c 'import sqlite3, sys; db = sqlite3.connect(sys.argv[1]); print(*db.execute("pragma integrity_check").fetchone(), *db.execute("select count(*) from coach").fetchone())' ~/league-before-update.sqlite3
   ```

3. Update, then sign in on the site and check that your account and league are there.
4. Delete the copy. It holds people's accounts and sessions, unlocked (ADR 0013).

   ```sh
   rm ~/league-before-update.sqlite3
   ```

If the update goes wrong, go back to the old version and the old data. Anything that changed since
the copy is lost, and live **Battles** end. Never add `-v` to `down`: it deletes the league's data.

```sh
docker compose -f deploy/compose.yaml down
git checkout <the version you wrote down>
docker compose -f deploy/compose.yaml build
docker compose -f deploy/compose.yaml run --rm --no-deps -T api \
  sh -c 'cd /var/lib/wcd && rm -f wcd.sqlite3-journal wcd.sqlite3-wal wcd.sqlite3-shm && cat > wcd.sqlite3' < ~/league-before-update.sqlite3
docker compose -f deploy/compose.yaml up -d --wait
```

To update again later, `git checkout main` first.

### Restore

On a new VM, first set it up as above, with the **same `WCD_ID_KEY`** from your password manager,
and start the stack. Make an address for the newest copy as in "Check a copy", then:

```sh
deploy/restore.sh "<address of the copy>"
```

It stops the API, saves what's on the server now as one more copy, puts the old data back and
starts the API again. If the copy holds people who have since left, it names them and asks whether
to leave them out. Afterwards everyone signs in again, and open **Coach Slots** need new invites.
Battles in progress carry on, but nobody can reach the site or join until it's done.

Copies are deleted after 30 days, so a server that stays down longer than that has none left.
