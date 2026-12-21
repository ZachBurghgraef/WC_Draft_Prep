# services/showdown

Our overlay on the pinned, MIT-licensed `pokemon-showdown` package (ADR 0003): league formats
and chat plugins, copied into the installed server at build time. The overlay itself arrives in
M3; for now this folder holds the planned tests so the contract is written down.

```sh
npm ci
npm test
```
