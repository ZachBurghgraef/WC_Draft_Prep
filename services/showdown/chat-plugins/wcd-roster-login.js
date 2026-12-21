// Roster login filter (ADR 0007, ADR 0010): the Battle Server only lets in Showdown users whose
// username is linked, on the league site, to a Coach who holds a Coach Slot. Everyone else is
// turned back into a guest, and guests can't enter battle rooms. (Showdown itself already stops
// guests from chatting or challenging.)
//
// Linking proves ownership: a Coach asks on the site, gets a one-time code, logs in here as that
// name (Showdown checks the password) and types `/leaguelink CODE`. Until then the name may stay
// logged in, outside battle rooms, so it can type the code.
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
  pending:
    "To finish linking this name to your league account, type /leaguelink followed by the " +
    "code from the league site's Account page. You can't join battles until then.",
  linked: (coach) => `Linked to ${coach}'s league account. You're in.`,
  badCode: "That code didn't work: it's for another name, or it expired. Get a new one on the " +
    "league site's Account page.",
  needsLogin: "Log in with the registered Showdown name you're linking first, then type the code.",
  notOnRoster: (name) =>
    `"${name}" isn't linked to a coach in the league. Link your Showdown username on the ` +
    "league site's Account page, then log in again.",
  unavailable:
    "The league site didn't answer, so we couldn't check your name. Try logging in again soon.",
  guestInBattle: "Log in with your league Showdown username to watch or play battles here.",
};

/**
 * The API calls, with the shared key. `checkAdmission(userid)` answers "admitted", "pending" or
 * "refused"; `confirmLink(userid, code)` answers the Coach's name, or null for a bad code.
 * Both fail closed: an error refuses.
 */
function apiClient({
  apiUrl = process.env.WCD_API_URL || "http://api:8000",
  key = process.env.WCD_BATTLE_SERVER_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  const call = async (path, init = {}) => {
    if (!key) throw new Error("WCD_BATTLE_SERVER_KEY is not set");
    return fetchImpl(`${apiUrl.replace(/\/$/, "")}${path}`, {
      ...init,
      headers: { "X-WCD-Battle-Server-Key": key, ...init.headers },
      signal: AbortSignal.timeout(5000),
    });
  };
  return {
    async checkAdmission(userid) {
      const res = await call(`/battle-server/admission/${encodeURIComponent(userid)}`);
      if (!res.ok) throw new Error(`admission check answered ${res.status}`);
      const body = await res.json();
      return body.admitted === true ? "admitted" : body.pending === true ? "pending" : "refused";
    },
    async confirmLink(userid, code) {
      const res = await call("/battle-server/showdown-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: userid, code }),
      });
      if (res.status === 422) return null;
      if (!res.ok) throw new Error(`link confirm answered ${res.status}`);
      return (await res.json()).coach;
    },
  };
}

/**
 * The filter's logic, with the API call injected so it can be tested without a server.
 * `defer` runs a refusal after Showdown finishes the rename that triggered the filter.
 */
function createRosterGate({
  checkAdmission,
  confirmLink = async () => null,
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
      (status) => {
        if (status === "admitted") {
          admitted.add(userid);
          log(`admitted ${userid}`);
        } else if (status === "pending") {
          // Stays logged in, kept out of battle rooms, so the name's owner can type the code.
          admitted.delete(userid);
          log(`${userid} is waiting to confirm a link`);
          defer(() => {
            if (user.id === userid) user.popup(messages.pending);
          });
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

  // `/leaguelink CODE`: the logged-in owner of a registered name confirms the site's link request.
  async function leaguelink(target, room, user) {
    const userid = user.id;
    if (!user.named || !user.registered) return user.popup(messages.needsLogin);
    const code = String(target || "").trim();
    if (!code) return user.popup(messages.pending);
    let coach;
    try {
      coach = await confirmLink(userid, code);
    } catch (err) {
      log(`link confirm for ${userid} failed: ${err && err.message}`);
      return user.popup(messages.unavailable);
    }
    if (!coach) return user.popup(messages.badCode);
    admitted.add(userid);
    log(`linked ${userid}`);
    user.popup(messages.linked(coach));
  }

  return { admitted, loginfilter, handlers: { onBeforeRoomJoin }, commands: { leaguelink } };
}

const api = apiClient();
const gate = createRosterGate({ checkAdmission: api.checkAdmission, confirmLink: api.confirmLink });

module.exports = {
  loginfilter: gate.loginfilter,
  handlers: gate.handlers,
  commands: gate.commands,
  // For tests:
  createRosterGate,
  apiClient,
  messages,
};
