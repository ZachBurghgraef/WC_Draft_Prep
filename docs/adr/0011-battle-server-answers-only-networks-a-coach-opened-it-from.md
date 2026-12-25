# The Battle Server answers only networks a Coach opened it from

Strangers who reach the **Battle Server**'s address should see nothing, not even a page (Zach, 2026-12-23). ADR 0010's login filter only acts once someone is connected, so Caddy now asks the API before passing on any `/showdown` request, and closes the connection without a reply unless the caller's network has a **battle pass**.

A **Coach** gets a pass by pressing "Open the battle server" on the site. The site gets a one-time ticket (1 minute) from the API and sends the browser to `/battle-pass/{ticket}` on the server; the API remembers the network that request came from (one IPv4 address, or an IPv6 /64) and redirects to the official Showdown client. The pass lasts 12 hours and ends early if the Coach signs out or no longer holds a **Coach Slot**. If the API is down, everyone is refused. Linking a Showdown name works the same way: open the server from the site, then type the code.

The pass only decides who gets an answer. Who may log in and battle is still ADR 0010's job.

## Considered Options

- A cookie on the server's domain. It would identify the browser rather than the network, but the official client (ADR 0004) runs on Showdown's domain, so it's a third-party cookie, which Safari and other browsers with strict privacy settings block.
- A secret in the server's address, one per Coach. The client accepts any host name, but this needs wildcard DNS and certificates, and host names aren't secret (DNS lookups and TLS show them).
- Host our own copy of the client on our domain, which makes a cookie work. Revisit if ADR 0004 changes for that reason.

## Consequences

- People on the same network as a Coach (a household, a campus, some phone carriers) can also reach the server during those 12 hours. A shared VPN address lets in anyone else on it. They see nothing and are disconnected unless they log in as a Coach (ADR 0012).
- A Coach who changes network, for example from Wi-Fi to phone data, has to open the server from the site again. A connection that's already open isn't cut when its pass ends.
- A Coach's address is personal, so it isn't written down. The API keeps passes only in memory, as a keyed hash with a key made at startup, so a restart ends every pass and Coaches open the server again; expired passes are dropped every 10 minutes. This needs the API to stay one process. The API's access log is off and Caddy's log leaves addresses out.
- It depends on Caddy seeing real client addresses. If Docker or a proxy hides them, every visitor looks the same, so the API refuses to give a pass to a private address and tells the Coach instead.
- The address itself still exists: the site needs the API on it, so strangers can see its certificate, `/health` and the API's "not found" and "sign in first" replies. The API's own endpoint list (`/docs`, `/openapi.json`) is now off unless `WCD_API_DOCS` is set.
