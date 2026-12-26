# Keep little about people, and let them leave

Zach wants as little personal information as possible collected about players, and what is collected not passed around (2026-12-23). Discord names stay readable; everything else is kept only where the league can't run without it.

- **Discord ID**: stored only as an HMAC, with the key (`WCD_ID_KEY`) in the server's settings and never in the database. That is enough to recognize someone who signs in again. A plain hash isn't: Discord IDs are public to anyone who shares a server with the person, so a list of them could be hashed and compared.
- **Discord's access token**: used once to ask who signed in, then cancelled.
- **Expired records**: sessions and unfinished Showdown links are deleted within a day of expiring, and invites 30 days after, so an old link can still say why it stopped working.
- **Leaving**: a **Coach** can delete their own account, and an **Admin** can remove a Coach from a **Coach Slot**. Removing someone from their last slot deletes the account. A **League**'s only Admin can't be removed, because nobody could invite anyone afterwards.
- **The Battle Server** never learns players' network addresses, sends nothing to the main Showdown server, and refuses `/savereplay`, which would upload the **Battle** with both names (`services/showdown/chat-plugins/wcd-privacy.js`).

Rules for later work:

- Player data never goes through GitHub Actions: the repo is public, so its logs and artifacts are too.
- Players stay out of the knowledge graph, which any Coach can query.
- A login to the **Battle Server** is noted only when that **Coach** has a **Match** within 5 hours, to tell who was a **No-show**. The note goes when the **Match** gets another time, and with the **Coach**.
- A new store of player data must be covered by `AccessStore._forget`, or say here why not.
  - `wcd_api.replays`, run by hand on a developer's computer, saves public Showdown replays and ladder ratings with their players' names in `services/api/data/`. Git ignores that folder, and the deployed API never writes there.

## Considered Options

- League nicknames instead of Discord names. More private, but Zach is happy for Discord names to be seen.
- Keep the Discord ID readable, so the site could message Coaches on Discord later. Nothing planned needs it. Going back would mean each Coach signing in again.
- Let Showdown see addresses, for its bans and flood limits. Only invited Coaches can log in, and removing the Coach from their slot does a ban's job.

## Consequences

- If `WCD_ID_KEY` is lost or changed, nobody's account is recognized and every Coach needs a new invite. Keep a copy, away from the database's backups: together they would allow checking whether a known Discord ID is in the league.
- Discord asks for permission at every sign-in, because the token was cancelled after the last one. Zach chose to keep it that way (2026-12-24).
- Someone removed while on the Battle Server stays connected until they disconnect; they can't log in again.
- Showdown (its client and login), Discord and Vercel still see their own visitors' addresses.
