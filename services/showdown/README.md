# services/showdown

Our overlay on the pinned, MIT-licensed `pokemon-showdown` package (ADR 0003): league formats
and chat plugins, copied into the installed server at build time. The formats and plugins
arrive in M3; for now this folder holds the planned tests so the contract is written down.

What's here today:

- `package.json` pins `pokemon-showdown` exactly. Upgrading Showdown is a version bump here.
- `config/config.js`: our settings, merged over Showdown's defaults (port, trusted proxy,
  no backdoor, no REPL).
- `Dockerfile`: installs the pinned package and copies the overlay in. `deploy/compose.yaml`
  runs it behind Caddy; see `deploy/README.md` to try it locally.

```sh
npm ci
npm test
```
