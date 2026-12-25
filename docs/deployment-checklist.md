# First deployment checklist

_Written 2026-12-21. Follows ADR 0005 (`docs/adr/0005-zero-cost-hosting-on-one-free-vm.md`) and
the hosting research in the project files (`research/hosting-recommendation.md`)._

The target is $0 a month:

| Piece | Host |
| --- | --- |
| `apps/web` (Next.js) | Vercel Hobby (project set up 2026-12-22, deploys from `main`) |
| `services/showdown` (**Battle Server**), `services/api` (FastAPI + knowledge graph), light worker | One Oracle Cloud Always Free Arm VM, Docker Compose, Caddy for HTTPS |
| Postgres (not needed for the first deploy) | Neon free plan |
| Heavy, occasional jobs | GitHub Actions |

**How to read this list**

- 👤 **Zach's account needed.** Sign-ups, payment cards, secrets and settings that only the repo
  owner can do. Claude can't do these for you.
- 🛠️ **Repo work.** Code and config that a Claude thread can write in a pull request.
- Tick each box (`- [x]`) in a PR as it's done, the same way `docs/PLAN.md` tracks milestones.

The 👤 steps in sections 2 to 5 don't depend on the 🛠️ code, so they can be done in any order,
any time. Section 6 needs everything above it.

---

## 1. Merge the open pull requests

- [x] 👤 Review and merge PR 7 (linters, planned tests for every milestone, injectable game
  format). It changes CI, so later deploy work builds on it.
- [x] 👤 Review and merge PR 8 (recommender scoring design spec).

## 2. Oracle Cloud: the free VM

- [x] 👤 Sign up for an Oracle Cloud Free Tier account. Pick the **home region** carefully: it
  can't be changed later, and free Arm capacity is easier to get in quieter regions. A US East
  region keeps the battle server close to most of the league.
- [x] 👤 **Upgrade the account to Pay As You Go.** It needs a card, but you're still billed $0
  inside the Always Free limits. Expect a temporary $100 hold on the card. This stops Oracle
  reclaiming the VM when it looks idle (under 20% CPU, network and memory over 7 days), which a
  small league server often will.
- [ ] 👤 Create a **budget alert** (Billing, Budgets) at $1 so any accidental paid resource
  emails you straight away.
- [x] 👤 Create the VM: shape `VM.Standard.A1.Flex` (Arm, Always Free eligible), Ubuntu 24.04,
  using the free allowance (2 OCPUs and 12 GB at the time of writing; check the console's
  "Always Free eligible" label). Keep the default boot volume. Paste in an SSH public key you
  generate for yourself.
  - If you get "Out of host capacity", retry later or in another availability domain. If it
    never comes, the fallbacks in ADR 0005 apply (Google Cloud e2-micro free, or a Hetzner VPS
    at about $7 a month).
- [x] 👤 Open ports 80 and 443 in the VCN's security list (ingress, TCP, source `0.0.0.0/0`).
  Leave 22 open for SSH.

The VM's own firewall also blocks 80 and 443 on Oracle's Ubuntu images; `deploy/setup-vm.sh`
opens them.

## 3. A hostname for HTTPS

Caddy needs a hostname, not a bare IP, to get a free Let's Encrypt certificate.

- [x] 👤 Pick one (chosen: DuckDNS, `wcd-league.duckdns.org`):
  - **Free:** a DuckDNS subdomain (for example `wcd-league.duckdns.org`) pointed at the
    VM's public IP.
  - **About $10 a year:** your own domain, with `battle.` and `api.` records pointing at the VM
    and the root pointing at Vercel. Nicer links, but it breaks the $0 target.
- [x] 👤 Point the hostname at the VM's public IP and tell the setup thread which name you chose.

## 4. Neon: Postgres (later)

Skip this for the first deploy: no code reads a Postgres connection string yet. It's needed only
if league data or the job queue moves to Postgres (`docs/research-questions.md`).

- [ ] 👤 Create a Neon account and a project (free plan: 1 GB storage, 100 compute-hours a month,
  sleeps after 5 idle minutes). Pick the AWS region closest to the Oracle region.
- [ ] 👤 Copy the **pooled** connection string (it ends in `sslmode=require`). It's a secret:
  keep it out of the repo and only paste it into the VM's `.env` and Vercel's environment
  settings.

## 5. Discord and Vercel

- [x] 👤 Create a Discord application in the Discord Developer Portal for sign-in (OAuth2).
  Note the client ID and secret; add the redirect URL `https://<site>/auth/discord/callback`
  once the Vercel URL is known. Until then, everything runs against the local stand-in
  (`services/api/src/wcd_api/dev/fake_discord.py`); switching is configuration only.
- [x] 👤 Create a Vercel account on the **Hobby** plan, import
  `ZachBurghgraef/WC_Draft_Prep`, and set the project's **Root Directory** to `apps/web`.
  Every push to `main` then deploys the site, and every PR gets a preview URL. `dev` has a fixed
  preview URL for trying work before it goes to `main` (`docs/branches.md`). Website deploys
  don't touch the battle server, so they're safe at any time.
- [x] 👤 Add the site's environment variables in Vercel: `WCD_API_URL` (the VM's HTTPS URL)
  and `DISCORD_CLIENT_ID`. The Discord secret goes only to the API (`deploy/.env`), not Vercel.
- [ ] 👤 Leave the production URL unshared until invite links work (M1). ADR 0007 keeps every
  feature behind sign-in; a preview URL is fine to look at before then.

## 6. Repo work before the first deploy

These are what's missing from the repo today. Most belong to milestones M1 and M3 in
`docs/PLAN.md`; the rest is deployment plumbing.

- [x] 🛠️ **Battle Server** (M3): `services/showdown` overlay on the pinned `pokemon-showdown`
  package, with the `[Gen 9] WC Draft Match` format and recording plugin (ADR 0003). The roster-only
  login filter is done (ADR 0007, ADR 0010).
- [x] 🛠️ **Sign-in and invite links** (M1): Discord sign-in, one-time invite links tied to a
  **Coach Slot**, every feature page behind sign-in, and the battle server's roster login filter
  (ADR 0010). Built and tested against a Discord stand-in.
- [x] 👤 Make the first Admin on the VM: `docker compose -f deploy/compose.yaml exec api python
  -m wcd_api.access.cli create-league "WC Draft League"`, then open the printed link.
- [ ] 🛠️ **Postgres** in the API: replace the in-memory job runner with a Postgres table as the
  job queue, with migrations.
- [x] 🛠️ **Dockerfiles** for `services/api` and `services/showdown`, built for `linux/arm64`.
  Multi-arch base images, so building on the VM gives Arm images; CI builds them on an Arm
  runner. Until M3 the battle server image runs plain pinned Showdown with our config only.
- [x] 🛠️ **`deploy/compose.yaml`** with three services: `showdown`, `api` and `caddy`. Volumes
  for Showdown's `logs/` and Caddy's certificates. Restart policy `unless-stopped`.
  - [ ] 🛠️ Add the worker (same image as `api`) once the Postgres job queue exists.
  - [ ] 🛠️ Add a volume for the knowledge graph file once it moves to pyoxigraph. Today the
    graph is built in memory from `dex.json` baked into the image, so there's nothing to keep.
- [x] 🛠️ **`deploy/Caddyfile`**: HTTPS for the hostname, reverse proxy to the API, and the battle
  server's WebSocket path (`/showdown/`) to Showdown. `SITE_ADDRESS` switches between local
  mode (`localhost`, self-signed) and the real hostname (Let's Encrypt).
- [x] 🛠️ **`deploy/.env.example`** listing every variable (no values), and `.env` in
  `.gitignore`. The public repo must never hold a secret.
- [x] 🛠️ **`deploy/smoke-test.sh`**: builds and starts the stack locally and checks the API,
  the knowledge graph and a Showdown WebSocket through Caddy. Runs in CI.
- [x] 🛠️ **`deploy/restart-test.sh`**: Coach accounts, slots, invites, sessions and linked Showdown
  names (API database), Showdown's logs and Caddy's certificates survive a restart, `down`/`up`,
  a rebuild and a Docker restart. Runs in CI.
- [x] 🛠️ **`deploy/setup-vm.sh`**: one-time VM setup. Docker and the Compose plugin, the iptables
  rules for 80 and 443, unattended security upgrades (all but Docker's, which would end live
  **Battles**), and a `deploy` user with the repo. `deploy/setup-vm-test.sh` checks it in CI.
- [ ] 🛠️ **Deploy workflow** (`.github/workflows/deploy.yml`), see section 8.

## 7. First bring-up on the VM

- [x] 👤 SSH in and run `deploy/setup-vm.sh` (commands in `deploy/README.md`). It clones the repo.
- [x] 👤 As the `deploy` user, create `deploy/.env` from `.env.example` with the real
  values (hostname, secrets). Save a copy of `WCD_ID_KEY` in your password manager: if it's
  lost, every coach needs a new invite (ADR 0013).
- [x] 👤 Run `docker compose -f deploy/compose.yaml up -d --build` (`deploy/README.md`).
- [ ] 👤 Check it works, or ask Claude to walk through it with you:
  - `https://<hostname>/health` (API) answers.
  - The official Showdown client connects to the battle server through Caddy.
  - A Showdown username that isn't on a **Roster** is turned away.
  - A test **Battle** between two roster accounts finishes and its **Full Log** and
    **Spectator View** are saved.
  - Restart the VM and confirm everything comes back on its own.

## 8. Deploy only between league Battles

Every deploy of the battle server ends the **Battles** in progress, so deploys never start
automatically.

- [ ] 🛠️ `deploy.yml` runs **only by hand** (`workflow_dispatch`), never on push.
- [ ] 🛠️ Before restarting anything it checks the battle server for live **Battles** and stops
  if there are any. If you go ahead anyway, it first runs Showdown's `/lockdown` so no new
  battles start, and waits for the current ones to end.
- [ ] 🛠️ Then it SSHes in and runs `git pull && docker compose up -d --build`, and checks the
  health URL afterwards.
- [ ] 👤 Add the repo secrets in GitHub (Settings, Secrets and variables, Actions): the VM's
  host, the `deploy` user, and a **separate** SSH private key made only for deploys (its public
  key goes in the `deploy` user's `authorized_keys`).
- [ ] 👤 Deploy when no **Match** is scheduled. Agreed match times are on the site (M4); until
  then, check the league's schedule by hand.

## 9. After the first deploy

- [ ] 👤 Turn on two-factor sign-in for Oracle, Neon, Vercel, Discord and GitHub. One
  compromised account takes the league down.
- [x] 🛠️ Encrypted backups of the league data, with a restore that CI rehearses (ADR 0014).
- [ ] 👤 Turn the backups on and check one copy, before real coaches join (`deploy/README.md`,
  "Backups").
- [ ] 🛠️ Back up the battle recordings too, once M3 saves them and it's settled how long they're
  kept (`docs/research-questions.md`).
- [ ] 👤 Glance at Oracle's billing page once a month for the first few months to confirm $0.

---

## Open questions

Deployment's open questions are logged in `docs/research-questions.md`: Neon or Postgres on the
VM, how reliable Oracle's free Arm VM is, and whether login works inside the embedded Showdown
client.
