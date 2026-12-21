// Our overrides on top of pokemon-showdown's config/config-example.js. Showdown merges this
// file over its defaults, so only settings we change belong here. The Docker image copies it
// into the installed package (ADR 0003: overlay, no fork).

// Caddy reaches the server over the Docker network; the port is never published directly.
exports.port = 8000;
exports.bindaddress = '0.0.0.0';

// Trust X-Forwarded-For from Caddy, so bans and rate limits see the player's real IP.
// Only private (Docker network) addresses can be the proxy.
exports.proxyip = ['10.0.0.0/8', '172.16.0.0/12', '192.168.0.0/16'];

// Main Showdown's staff get no admin access here (the default would grant it).
exports.backdoor = false;

// No REPL sockets inside the container.
exports.repl = false;
