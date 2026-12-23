// Keeps players' information on this server (ADR 0013). Three things Showdown does by default,
// turned off:
//
// - It learns every player's network address, looks it up in DNS, and shows it to moderators.
//   config.js no longer reads the address Caddy passes on, so all connections would look like one
//   person. Here each connection gets its own made-up address instead, so a ban or a limit that
//   works by address can't hit everyone, and nothing is looked up.
// - It sends requests to the main Showdown server (user counts, uploaded replays). Checking a
//   login doesn't need them: the signature is checked here with Showdown's public key.
// - `/savereplay` uploads the battle, with player names, to the main Showdown site.
//
// CommonJS, and copied into dist/server/chat-plugins/, like wcd-roster-login.js.
"use strict";

const REPLAY_MESSAGE =
  "Replays of league battles aren't uploaded to Pokémon Showdown. You can still save your own " +
  'copy with "Download replay".';

/** 10.0.0.1, 10.0.0.2, ...: private addresses, so never anyone's real one. */
function placeholderAddresses() {
  let n = 0;
  return () => {
    n = (n % 0xfffffe) + 1;
    return `10.${n >> 16}.${(n >> 8) & 255}.${n & 255}`;
  };
}

function hideAddresses(Users, IPTools) {
  const connect = Users.socketConnect;
  const nextAddress = placeholderAddresses();
  Users.socketConnect = (worker, workerid, socketid, _ip, protocol) =>
    connect(worker, workerid, socketid, nextAddress(), protocol);
  IPTools.lookup = () => Promise.resolve({ dnsbl: null, host: "", shortHost: "", hostType: "" });
}

function silenceLoginServer(LoginServer) {
  for (const server of [
    LoginServer,
    LoginServer.ladderupdateServer,
    LoginServer.prepreplayServer,
  ]) {
    server.disabled = true; // request() then answers with an error, which its callers handle
    server.requestQueue = []; // drop what was queued during startup
    server.instantRequest = () => Promise.resolve([null, new Error("Login server disabled.")]);
  }
}

function savereplay() {
  this.errorReply(REPLAY_MESSAGE);
}

// Showdown's globals; absent in unit tests.
if (typeof Users !== "undefined") hideAddresses(Users, IPTools);
if (typeof LoginServer !== "undefined") silenceLoginServer(LoginServer);

module.exports = {
  commands: { savereplay, uploadreplay: "savereplay" },
  // For tests:
  placeholderAddresses,
  REPLAY_MESSAGE,
};
