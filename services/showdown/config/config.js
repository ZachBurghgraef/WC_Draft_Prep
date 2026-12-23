// Our overrides on top of pokemon-showdown's config/config-example.js. Showdown merges this
// file over its defaults, so only settings we change belong here. The Docker image copies it
// into the installed package (ADR 0003: overlay, no fork).

// Caddy reaches the server over the Docker network; the port is never published directly.
exports.port = 8000;
exports.bindaddress = '0.0.0.0';

// Never read players' addresses from Caddy's X-Forwarded-For (ADR 0013). Who may play is decided
// by the league login, not by address; chat-plugins/wcd-privacy.js handles the rest.
exports.proxyip = false;

// Main Showdown's staff get no admin access here (the default would grant it).
exports.backdoor = false;

// No REPL sockets inside the container.
exports.repl = false;

// Load our plugins before anyone can connect. By default Showdown waits a few seconds, and people
// reconnecting after a restart would get in before the plugins are there.
exports.startuphook = () => Chat.loadPlugins();
