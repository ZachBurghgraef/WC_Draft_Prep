# Encrypted backups the server can't read or delete, gone after 30 days

The server's database needs a copy somewhere else before real **Coaches** join, without spreading their information around (ADR 0013). Zach chose private storage on their own Oracle account, with old copies deleted after 30 days (2026-12-24).

- **What:** the API's whole database, minus sessions, Showdown link codes, battle tickets and **Invite Links** (`LEFT_OUT` in `services/api/src/wcd_api/backup.py`). Old ones could sign in someone who signed out, or revive a cancelled invite. New tables are included unless someone lists them there.
- **When:** within 10 minutes of a change, and once a day regardless, because the storage deletes by age.
- **Who can read a copy:** only someone with the private key, which is in Zach's password manager. The server has the public key, so it can lock copies but not open them. `WCD_ID_KEY` is never in a copy; a keyed check of it is, so a restore can say when the two don't match.
- **What the server can do to copies:** upload new ones. Its address for the bucket can't read, list or delete, and copies have unguessable names so old ones can't be overwritten.
- **Deleted accounts:** the next copy no longer has them, and older copies are gone 30 days later. A restore names anyone in the copy whom the server no longer has, and asks whether to leave them out.

## Considered Options

- **Another company's storage** (Cloudflare R2, Backblaze). Survives losing the Oracle account, but one more company would hold player data, even if locked.
- **Oracle's own disk backups.** No code, but they hold everything on the disk, `deploy/.env` and its keys included, and can't leave anything out.
- **GitHub Actions.** Ruled out by ADR 0013: the repo is public.
- **Fewer than 30 days.** Forgets people sooner, but a server that breaks between **Seasons** could go unnoticed until no copy is left.

## Consequences

- Lose the private key and every copy is useless. Lose `WCD_ID_KEY` and a restore brings back accounts nobody can sign in to.
- The copies and the server share one Oracle account. Losing that account loses both.
- Battle logs and chat logs (`showdown_logs`) aren't backed up. Decide with "How long to keep saved Battles" (`docs/research-questions.md`).
- Moving to Postgres means a new way to make the copy; `wcd_api.backup` refuses to run on anything but SQLite.
