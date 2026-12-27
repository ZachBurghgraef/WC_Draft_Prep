# services/showdown

Our overlay on the pinned, MIT-licensed `pokemon-showdown` package (ADR 0003): league formats
and chat plugins, copied into the installed server at build time.

What's here today:

- `package.json` pins `pokemon-showdown` exactly. Upgrading Showdown is a version bump here.
  It also forces `websocket-driver` 0.8.3: the version Showdown's connection library asks for has
  known bugs that let someone crash the server. Drop the override once a Showdown upgrade brings
  0.8.3 or later by itself.
- `config/config.js`: our settings, merged over Showdown's defaults (port, no player
  addresses, no backdoor, no REPL).
- `chat-plugins/wcd-roster-login.js`: the roster login filter (ADR 0007, ADR 0010). A login is
  admitted only if the name is registered on Showdown and the API says it's linked to a Coach
  who holds a Coach Slot; anyone else is turned back into a guest. Until someone
  is admitted they see nothing, and after 2 minutes they're disconnected (ADR 0012). A name the
  Coach has asked to link gets 10 minutes and a tab to type the code from the site's Account page,
  which makes the link.
  Fails closed.
- `chat-plugins/wcd-league-api.js`: the one link to the API, used by the login filter and the league
  matches: address, shared key, 10-second timeout, and whether the API refused or didn't answer.
  Settings: `WCD_API_URL`, `WCD_BATTLE_SERVER_KEY`. `shared/battle-server-api.json` has an example
  of every call; `tests/league-api.test.ts` and the API's `tests/battles/test_battle_server_api.py`
  both check it, so change it when a call or an answer changes.
- `chat-plugins/wcd-privacy.js`: keeps players' information on this server (ADR 0013). Showdown
  never sees players' network addresses, sends nothing to the main Showdown server, and
  `/savereplay` is off.
- `config/custom-formats.js`: `[Gen 9] WC Draft Match`, the format a league **Match** is played in.
  Practice uses Showdown's own `[Gen 9] Draft`.
- `chat-plugins/wcd-league-battles.js`: for that format, asks the API whether a **Team** may play and
  who may Terastallize, says in the battle room which **Match** it is, and sends the finished
  **Battle** to the API. Unsent ones wait in `logs/wcd-battles/` and are tried again every minute.
  One the API can't read is kept there as `.refused` for two weeks (ADR 0016).
- `chat-plugins/wcd-practice-stats.js`: when a practice **Battle** (`[Gen 9] Draft`) ends, asks the API what
  each Pokémon did and shows it to everyone in the battle. Nothing is saved, not even in the
  battle's own log, so it's gone once they close the battle or reload. **Sets** aren't shown.
- `Dockerfile`: installs the pinned package and copies the overlay in, with everything in
  `chat-plugins/`, so a new plugin only needs its file there. `deploy/compose.yaml`
  runs it behind Caddy; see `deploy/README.md` to try it locally.

```sh
npm ci
npm test   # unit tests, plus tests/end-to-end.test.ts, which starts the real server with our
           # overlay and logs in with assertions signed by a test key
```
