# Open experiments and research questions

A project-wide log of experiments that are running or planned and research questions that are
still open. Add an entry when something is marked experimental or left open in a spec; move it
to **Closed** with a one-line answer and a link when it's settled.

Each entry: the question, where it came from, and its status (`open`, `running`, `closed`).

## Open

### Player skill in the recommender (standing: raise every time)

- **Question:** Should the recommender, and its back-test, account for how good each **Coach** is? If so, how?
- **Source:** `.scratch/recommender/spec.md` (Zach, 2026-12-20). Ignored for now by choice, but Zach asked that it be raised every time the recommender is revisited.
- **Status:** open

### Loop scoring

- **Question:** Do directed loops (offensive along `covers`, defensive along `resists`) predict **Roster** strength? How should loop length map to a score, and how do loops combine with pairwise metrics? Shorter loops score higher for now.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open (experimental; out of the default score until back-testing supports it)

### Offence/defence weight schedule

- **Question:** Are the assumed linear endpoints right (pick 1 all offence, last pick all defence)? The shape stays linear by decision; only the endpoints and slope are open.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Type distribution weighting for offensive coverage

- **Question:** Does weighting types by a distribution (for example the remaining **Free Agent** pool, or usage) beat weighting every type equally?
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open (equal weights to start)

### Co-occurrence data source comparison

- **Question:** Which source gives better "drafted together" / "used together" signal: Smogon standard metagame usage (OU, Ubers, all metagames) or past Smogon draft leagues?
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Back-test method

- **Question:** Which past Smogon draft leagues to use, how to get their **Rosters** and final standings, which seasons to hold out, and which rank-correlation measure to report.
- **Source:** `.scratch/recommender/spec.md`
- **Status:** open

### Matchup prep: what goes on the facts tab

- **Question:** What else goes on the new facts tab? How is a type gap ranked on the main view?
- **Settled so far:** Pokémon Draft Lab is the model for what to show, and the facts of the matchup get their own tab, which includes the strong **Sets** tab. Speed tiers come first on the main view. Prep stays open during the **Battle**, except the damage calc. Newcomers get the same dense page, with explanations on hover or tap. The main view is short (a ranked list of both teams' speeds, each team's biggest type gaps and the support move grid), and the facts tab has the speed chart and every number. Prep only shows facts and never suggests a plan.
- **Source:** `.scratch/matchup-prep/spec.md` (Zach, voice call 2026-12-22). Decide before M5.
- **Status:** open

### Battle metric design: good switches and per-Coach metrics

- **Question:** How should "good switches" (% HP saved by switching out of a threatened KO or heavy damage, via the Smogon damage calc) be defined: the threat threshold, which opposing move counts? Which other per-**Coach** metrics come first?
- **Settled so far:** a switch only counts if the opponent actually used a damaging move that turn. Compute it both from real **Sets** and from the **Coach's** visible information, and treat the gap as its own metric. Store damage for every damaging option the opponent had; still open: which option is the baseline for the headline number.
- **Source:** `.scratch/battle-analytics/spec.md` (Zach, 2026-12-20). Per-**Coach** metrics are the focus; league-wide is low priority.
- **Status:** open

### Neon or Postgres on the VM

- **Question:** Keep Postgres on Neon's free plan, or run it in the same Docker Compose file on the Oracle VM? Neon sleeps after 5 idle minutes, so the first request after a quiet spell waits for it to wake; Postgres on the VM avoids that and the network hop, but backups become ours to run.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open (Neon is the default for now)

### Reliability of Oracle's free Arm VM

- **Question:** Does the Always Free Arm VM stay up without being reclaimed or limited, even on Pay As You Go? Note how long it runs without trouble before the first **Season**.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

### Login inside the embedded Showdown client

- **Question:** Does Showdown login work inside the iframe on the `/battle` page (ADR 0004) on Safari and strict privacy settings, or will most **Coaches** end up on the open-in-new-tab fallback? Check during the first bring-up.
- **Source:** `docs/deployment-checklist.md` (2026-12-21)
- **Status:** open

### Real player IPs behind Caddy

- **Question:** Does Showdown see each player's real IP behind Caddy (needed for its bans and rate limits)? `services/showdown/config/config.js` trusts `X-Forwarded-For` from private Docker addresses (`proxyip`), and Caddy sets that header, but it's only been checked with one local client. Confirm on the VM with two players on different networks (`/ip` as an admin).
- **Source:** Docker and Caddy setup (2026-12-21)
- **Status:** open

### Arm image size and build time on the VM

- **Question:** How long does `docker compose up --build` take on the 2-core Arm VM, and is the disk enough? The API image's first stage installs the whole web app to run `export-dex`. If builds are slow, build the images in GitHub Actions (free Arm runners) and pull them from GHCR instead of building on the VM.
- **Source:** Docker and Caddy setup (2026-12-21)
- **Status:** open

### Which league rules live in the battle server's format file, and which are looked up live

- **Question:** A custom format (for example `[Gen 9] WC Draft`) is a file in the `services/showdown` overlay, committed to git and copied into the image at build time (ADR 0003). Changing it means a rebuild and restart, which ends **Battles** in progress, or Showdown's `/hotpatch formats` on the running server (but a hotpatched file that isn't also committed is lost at the next rebuild). Which rules belong in that file (clauses, mechanics, standing bans), and which should the battle server read live from league settings so an **Admin** can change them with no deploy (**Rosters**, point values, per-league bans, a second format)? How does it read them: polling the API, or the site pushing changes?
- **Source:** Zach, review of PR 11 (2026-12-21). Decide before M3's format and roster-only team validation.
- **Status:** open

## Closed

### Recommender graph storage

- **Question:** Store the recommender's edges in Postgres or a graph database?
- **Answer (Zach, 2026-12-20):** Postgres tables, loaded into NetworkX in the Python API for loop and path computation. See `docs/adr/0009-recommender-edges-in-postgres-with-networkx.md`.
- **Status:** closed
