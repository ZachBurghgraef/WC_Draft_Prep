# The Battle Server admits registered Showdown names linked to a Coach Slot

ADR 0007 says only **Coaches** get onto the **Battle Server**. The official Showdown client logs in with a Showdown name, not a Discord account, and that name is proven by the main Showdown login server's signed assertion only if the name is **registered** (has a password). So the roster login filter admits a login only when (1) Showdown says the name is registered and (2) the API says that name is linked, on the site, to a Discord account that holds a **Coach Slot**. Unregistered names are always refused, because anyone can pick one.

A name is linked only once its owner proves it (Zach, 2026-12-21). On `/account` a Coach asks to link a name and gets a one-time code (6 characters, 30 minutes). They log in to the Battle Server as that name, which Showdown checks with its password, and type `/leaguelink CODE`; the server passes the code to the API, which makes the link. Until then the name may stay logged in but is kept out of battle rooms. Asking for someone else's name changes nothing and blocks nobody, and proving ownership moves a name away from any Coach who had it.

The filter asks the API on every login (`GET /battle-server/admission/{name}` with a shared key, kept off the internet by Caddy), fails closed when the API doesn't answer, and turns a refused user back into a guest with a popup. Guests are also kept out of battle rooms; Showdown already stops them chatting or challenging.

## Considered Options

- Run our own login server, so the site signs Showdown assertions for the Discord user directly. Strongest link, but the embedded official client (ADR 0004) talks to Showdown's login server, so this means hosting our own client too. Revisit if name linking is abused.
- Cache the roster in the plugin. Saves a request per login, but a newly linked name or a removed Coach wouldn't apply at once; at 12 to 30 users the request is free.

## Consequences

- Linking takes one extra step on the Battle Server. An Admin approving each link was the other option considered; the code needs no Admin and proves more.
- The Battle Server can't be used without the API running.
