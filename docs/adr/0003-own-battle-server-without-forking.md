# Our own Showdown battle server, extended without forking

League battles run on our own Showdown server from the first build, because only our own server can record the **Full Log** and admit only roster members. We pin the MIT-licensed `pokemon-showdown` package and add our formats and plugins as an overlay copied in at build time, so upgrading is a version bump. Confirmed working on 0.11.11: `config/custom-formats.ts` and `server/chat-plugins/*.ts` copied into the package and built with its own `node build`.

## Considered Options

- Play on main Showdown and import replays: no setup, but only the **Spectator View** and no access control. Dropped once Zach decided to build the battle server in the first build.
