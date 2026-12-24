# deploy/

The back end on one machine (ADR 0005): **Caddy** terminates HTTPS and forwards to the **API**
(`services/api`) and the **Battle Server** (`services/showdown`). The website itself runs on
Vercel, not here. The full setup steps are in `docs/deployment-checklist.md`.

| File | What it is |
| --- | --- |
| `compose.yaml` | The three services, their volumes (league data, Showdown logs, certificates) and restart policy. |
| `Caddyfile` | HTTPS for `SITE_ADDRESS`; `/showdown/*` goes to Showdown (WebSockets included) for networks a Coach opened it from, everything else to the API. |
| `.env.example` | Every setting, with no secrets. Copy to `deploy/.env` (gitignored). |
| `smoke-test.sh` | Builds and starts the stack locally, checks it through Caddy, stops it. |
| `restart-test.sh` | Checks that kept data survives a restart, `down`/`up`, a rebuild and a Docker restart: Coach accounts, slots, invites, sessions and linked Showdown names (API database), Showdown's logs and Caddy's certificates. |
| `test-lib.sh` | What the two tests share: signing a Coach in. |
| `compose.test.yaml` | Test-only: adds the Discord stand-in and accepts local addresses, for both tests. Never use it on the VM. |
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
deploy/restart-test.sh          # kept data survives restarts (scripts/verify.sh deploy runs both)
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
