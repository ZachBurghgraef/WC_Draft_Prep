// Roster login filter (ADR 0007): the Battle Server only lets in Showdown users whose username
// is linked, on the league site, to a Coach who holds a Coach Slot. Everyone else is turned back
// into a guest, and guests can't enter battle rooms. (Showdown itself already stops guests from
// chatting or challenging.)
//
// The Docker image copies this file into pokemon-showdown's dist/server/chat-plugins/, where
// Showdown loads every .js file as a chat plugin (ticket 11, ADR 0003). It is CommonJS because
// Showdown loads plugins with require().
//
// Settings (environment):
//   WCD_API_URL            the API, e.g. http://api:8000 on the Compose network
//   WCD_BATTLE_SERVER_KEY  shared key the API expects; with none set, nobody is admitted
"use strict";

const UNREGISTERED = "1"; // Showdown's usertype for a name with no password on the login server

const messages = {
  unregistered:
    "This is the WC Draft League's private battle server. Log in with a registered Showdown " +
    "name (one with a password), linked to your account on the league site.",
  notOnRoster: (name) =>
    `"${name}" isn't linked to a coach in the league. Link your Showdown username on the ` +
    "league site's Account page, then log in again.",
  unavailable:
    "The league site didn't answer, so we couldn't check your name. Try logging in again soon.",
  guestInBattle: "Log in with your league Showdown username to watch or play battles here.",
};

/** Asks the API whether a Showdown user id may log in. Fails closed. */
function apiAdmission({
  apiUrl = process.env.WCD_API_URL || "http://api:8000",
  key = process.env.WCD_BATTLE_SERVER_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  return async (userid) => {
    if (!key) throw new Error("WCD_BATTLE_SERVER_KEY is not set");
    const url = `${apiUrl.replace(/\/$/, "")}/battle-server/admission/${encodeURIComponent(userid)}`;
    const res = await fetchImpl(url, {
      headers: { "X-WCD-Battle-Server-Key": key },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`admission check answered ${res.status}`);
    const body = await res.json();
    return body.admitted === true;
  };
}

/**
 * The filter's logic, with the API call injected so it can be tested without a server.
 * `defer` runs a refusal after Showdown finishes the rename that triggered the filter.
 */
function createRosterGate({
  checkAdmission,
  defer = (fn) => setImmediate(fn),
  log = (msg) => console.log(`[wcd-roster-login] ${msg}`),
}) {
  /** User ids the API admitted since this server started. Gates entry to battle rooms. */
  const admitted = new Set();

  function refuse(user, userid, message) {
    admitted.delete(userid);
    defer(() => {
      if (user.id !== userid) return; // they already changed name
      user.popup(message);
      user.resetName();
    });
  }

  function loginfilter(user, oldUser, usertype) {
    const userid = user.id;
    const name = user.name;
    if (usertype === UNREGISTERED) {
      log(`refused unregistered name ${userid}`);
      return refuse(user, userid, messages.unregistered);
    }
    return checkAdmission(userid).then(
      (ok) => {
        if (ok) {
          admitted.add(userid);
          log(`admitted ${userid}`);
        } else {
          log(`refused ${userid}: not on a roster`);
          refuse(user, userid, messages.notOnRoster(name));
        }
      },
      (err) => {
        log(`refused ${userid}: ${err && err.message}`);
        refuse(user, userid, messages.unavailable);
      },
    );
  }

  function onBeforeRoomJoin(room, user) {
    if (!room.battle || admitted.has(user.id)) return;
    // Showdown can't cancel a join from here, so leave right after it completes.
    defer(() => {
      user.leaveRoom(room);
      user.popup(messages.guestInBattle);
    });
  }

  return { admitted, loginfilter, handlers: { onBeforeRoomJoin } };
}

const gate = createRosterGate({ checkAdmission: apiAdmission() });

module.exports = {
  loginfilter: gate.loginfilter,
  handlers: gate.handlers,
  // For tests:
  createRosterGate,
  apiAdmission,
  messages,
};
