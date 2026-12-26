# Embed the official Showdown client for battles

The battle page embeds the official Showdown client, pointed at our **Battle Server**, in an iframe, with an open-in-new-tab fallback for browsers that block its third-party login cookies. It's the least work for 12 to 30 people.

Learn's lessons follow the same decision: they load Showdown's battle scene, unmodified, from play.pokemonshowdown.com into a sandboxed iframe and feed it logs from `@pkmn/sim`. If it can't load, the lesson carries on with its text.

Watching a finished **Battle** again uses that same iframe (`apps/web/src/components/battle-scene/`), fed the saved **Spectator View** with our own controls under it. The log goes from our API to the browser and never to Showdown.

## Considered Options

- Link out only: no work, but players leave the site and nothing can sit beside the battle.
- Host our own copy of the client: fixes the cookie problem; the AGPL only asks us to publish changes, which a public repo already does. The next step if the iframe falls short.
- Our own battle screen with `@pkmn/client` / `@pkmn/view`: fully ours but far too much work for now.
