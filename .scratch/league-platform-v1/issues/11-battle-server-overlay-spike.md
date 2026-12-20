Type: task
Status: resolved

# Confirm the Battle Server overlay loads on the current release

## Question

Install the pinned pokemon-showdown release, copy in a minimal custom format, login plugin and recording plugin as an overlay, and confirm the server starts and uses them. If it can't, ADR 0003 falls back to a thin fork; record what failed.

## Answer (2026-12-20)

The overlay works on `pokemon-showdown` 0.11.11 (current npm release), no fork needed:

- Copy our files into the installed package's source folders, then run its `node build`:
  `config/custom-formats.ts` (Showdown loads it automatically if present) and
  `server/chat-plugins/<name>.ts` (every file there is loaded as a plugin).
- A `[Gen 9] WC Draft` custom format on `Standard Draft` with bans on Last Respects, Shed Tail and
  Moody loaded, and the team validator rejected a Kingambit with Last Respects.
- A plugin exporting `loginfilter` (runs on every login) and `handlers.onBattleEnd` (gets the
  battle, winner, players and `inputLog`) compiled and loaded; the server started and served on
  its port. Not yet exercised end to end with a real client login and battle.
- Setup gotchas: create `logs/` subfolders and `config/chat-plugins/` before first start, and
  copy `config/config-example.js` to `config/config.js`.
