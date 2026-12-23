// Roster login filter (ADR 0007, ADR 0010, ADR 0012): people on the Battle Server are logged in as
// a Showdown name that is linked, on the league site, to a Coach who holds a Coach Slot, or they
// aren't on it. There is no guest view.
//
// Showdown's protocol connects first and logs in second, so every connection starts out as a
// guest. Until it is admitted it is "held": it joins no rooms, and everything it sends except
// logging in is kept back and run once it is admitted. If that takes too long, it's disconnected.
//
// Linking proves ownership: a Coach asks on the site, gets a one-time code, logs in here as that
// name (Showdown checks the password) and types the code (or `/leaguelink CODE`). The name
// stays held, with more time, so it can.
//
// The Docker image copies this file into pokemon-showdown's dist/server/chat-plugins/, where
// Showdown loads every .js file as a chat plugin (ticket 11, ADR 0003). It is CommonJS because
// Showdown loads plugins with require().
//
// Settings (environment):
//   WCD_API_URL            the API, e.g. http://api:8000 on the Compose network
//   WCD_BATTLE_SERVER_KEY  shared key the API expects; with none set, nobody is admitted
//   WCD_LOGIN_SECONDS      how long a connection may take to log in (default 120)
"use strict";

const UNREGISTERED = "1"; // Showdown's usertype for a name with no password on the login server

const LOGIN_MS = Number(process.env.WCD_LOGIN_SECONDS || 120) * 1000; // how long a connection may take to log in
const LINK_MS = 10 * 60 * 1000; // the same, once it's logged in as a name waiting for its code
const SWEEP_MS = 5 * 1000;
const MAX_HELD = 20; // messages kept per held connection
const HELD_MAY_SEND = /^\/(trn|leaguelink|logout)\b/;
const BARE_CODE = /^\s*[a-z0-9]{6}\s*$/i;

// The official client only has a box to type in when a chat room is open, and a held name is in
// none. So it's shown a chat tab that only it can see: no such room exists on the server.
const LINK_TAB = ">leaguelink\n|init|chat\n|title|Link your name\n";
const CLOSE_LINK_TAB = ">leaguelink\n|deinit";

const messages = {
  unregistered:
    "This is the WC Draft League's private battle server. Log in with a registered Showdown " +
    "name (one with a password), linked to your account on the league site.",
  pending:
    "To finish linking this name to your league account, type the code from the league site's " +
    "Account page here. You can't see or do anything else until then.",
  linked: (coach) => `Linked to ${coach}'s league account. You're in.`,
  badCode: "That code didn't work: it's for another name, or it expired. Get a new one on the " +
    "league site's Account page.",
  needsLogin: "Log in with the registered Showdown name you're linking first, then type the code.",
  notOnRoster: (name) =>
    `"${name}" isn't linked to a coach in the league. Link your Showdown username on the ` +
    "league site's Account page, then log in again.",
  unavailable:
    "The league site didn't answer, so we couldn't check your name. Try logging in again soon.",
  timedOut:
    "Disconnected: this is the WC Draft League's private battle server, for coaches who are " +
    "logged in. Reconnect to try again.",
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
 * Who is admitted, with the API call injected so it can be tested without a server. `onAdmit` and
 * `onHold` run when a user is let in or stops being let in. `defer` runs a refusal after Showdown
 * finishes the rename that triggered the filter.
 */
function createRosterGate({
  checkAdmission,
  confirmLink = async () => null,
  onAdmit = () => {},
  onHold = () => {},
  defer = (fn) => setImmediate(fn),
  log = (msg) => console.log(`[wcd-roster-login] ${msg}`),
}) {
  // Kept on Showdown's User, as the id that was admitted, so a new name is never covered by it
  // and `/hotpatch chat` (which reloads this file) doesn't forget who is in.
  const isAdmitted = (user) => Boolean(user.named) && user.wcdAdmittedAs === user.id;
  const isPending = (user) => Boolean(user.named) && user.wcdPendingAs === user.id;

  function admit(user) {
    user.wcdAdmittedAs = user.id;
    user.wcdPendingAs = null;
    onAdmit(user);
  }

  function forget(user) {
    user.wcdAdmittedAs = null;
    user.wcdPendingAs = null;
  }

  function refuse(user, userid, message) {
    defer(() => {
      if (user.id !== userid) return; // they already changed name
      forget(user);
      user.popup(message);
      user.resetName();
    });
  }

  function loginfilter(user, oldUser, usertype) {
    const userid = user.id;
    const name = user.name;
    if (!isAdmitted(user)) onHold(user);
    if (usertype === UNREGISTERED) {
      log(`refused unregistered name ${userid}`);
      return refuse(user, userid, messages.unregistered);
    }
    return checkAdmission(userid).then(
      (status) => {
        if (user.id !== userid) return; // they already changed name
        if (status === "admitted") {
          log(`admitted ${userid}`);
          admit(user);
        } else if (status === "pending") {
          forget(user);
          user.wcdPendingAs = userid;
          onHold(user);
          log(`${userid} is waiting to confirm a link`);
          defer(() => {
            if (user.id === userid) user.send(`${LINK_TAB}|raw|${messages.pending}`);
          });
        } else {
          log(`refused ${userid}: not on a roster`);
          refuse(user, userid, messages.notOnRoster(name));
        }
      },
      (err) => {
        log(`could not check ${userid}: ${err && err.message}`);
        // A second tab during an API hiccup shouldn't throw a Coach out of their battle. The new
        // tab joined their user after Showdown checked the password, so let it in too.
        if (isAdmitted(user)) return admit(user);
        refuse(user, userid, messages.unavailable);
      },
    );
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
    log(`linked ${userid}`);
    if (user.id !== userid) return;
    user.send(CLOSE_LINK_TAB);
    user.popup(messages.linked(coach));
    admit(user);
  }

  // Someone who comes back is checked again before they see anything.
  return { isAdmitted, isPending, loginfilter, handlers: { onDisconnect: forget }, commands: { leaguelink } };
}

/**
 * Holds every connection that isn't admitted. Showdown has no plugin hook for "may this user join
 * a room or run a command", so this wraps the three User methods everything goes through:
 * `joinRoom`, `chat` (all incoming messages) and `resetName` (log out and refusals).
 */
function createHold({ Users, Rooms, Chat, isAdmitted, isPending, now = Date.now }) {
  const held = new WeakMap(); // connection -> messages to run once admitted
  const heldSince = new WeakMap(); // connection -> when the sweep first saw it held
  const released = new WeakSet(); // connections already let in
  const proto = Users.User.prototype;
  const original = { joinRoom: proto.joinRoom, chat: proto.chat, resetName: proto.resetName };

  /** Takes a user who isn't admitted (any more) out of every room. */
  function hold(user) {
    for (const connection of user.connections) released.delete(connection);
    for (const roomid of [...user.inRooms]) user.leaveRoom(roomid);
  }

  /** Does what Showdown does at login, which was held back, then what the client asked for. */
  function release(user) {
    Rooms.global.rejoinGames(user);
    for (const connection of [...user.connections]) {
      if (released.has(connection)) continue; // another tab, already in the rooms it wants
      released.add(connection);
      Rooms.global.autojoinRooms(user, connection);
      const messages = held.get(connection) || [];
      held.delete(connection);
      for (const message of messages) Chat.parse(message, null, user, connection);
    }
    Rooms.global.checkAutojoin(user);
  }

  function install() {
    proto.joinRoom = function (roomid, connection) {
      if (isAdmitted(this)) return original.joinRoom.call(this, roomid, connection);
    };
    proto.chat = function (message, room, connection) {
      if (isAdmitted(this) || HELD_MAY_SEND.test(message)) {
        return original.chat.call(this, message, room, connection);
      }
      if (isPending(this) && BARE_CODE.test(message)) {
        return original.chat.call(this, `/leaguelink ${message.trim()}`, null, connection);
      }
      const messages = held.get(connection) || [];
      if (!room && messages.length < MAX_HELD) held.set(connection, [...messages, message]);
    };
    proto.resetName = function (...args) {
      const result = original.resetName.apply(this, args);
      if (!isAdmitted(this)) hold(this);
      return result;
    };
    // Showdown loads plugins a few seconds after it starts, so someone may already be in.
    for (const user of new Set(Users.users.values())) if (!isAdmitted(user)) hold(user);
  }

  /** Disconnects whoever has been held too long. Changing to another refused name buys no time. */
  function sweep() {
    for (const connection of [...Users.connections.values()]) {
      const user = connection.user;
      if (!user) continue;
      if (isAdmitted(user)) {
        heldSince.delete(connection);
        continue;
      }
      const since = heldSince.get(connection) ?? now();
      heldSince.set(connection, since);
      if (now() - since < (isPending(user) ? LINK_MS : LOGIN_MS)) continue;
      connection.popup(messages.timedOut);
      connection.destroy();
    }
  }

  return { install, uninstall: () => Object.assign(proto, original), hold, release, sweep };
}

const api = apiClient();
let hold = null; // made in start(), once Showdown's globals exist
const gate = createRosterGate({
  checkAdmission: api.checkAdmission,
  confirmLink: api.confirmLink,
  onAdmit: (user) => hold && hold.release(user),
  onHold: (user) => hold && hold.hold(user),
});
let sweeper = null;

module.exports = {
  loginfilter: gate.loginfilter,
  handlers: gate.handlers,
  commands: gate.commands,
  start() {
    const { Users, Rooms, Chat } = globalThis;
    hold = createHold({ Users, Rooms, Chat, isAdmitted: gate.isAdmitted, isPending: gate.isPending });
    hold.install();
    sweeper = setInterval(hold.sweep, SWEEP_MS);
  },
  destroy() {
    clearInterval(sweeper);
    if (hold) hold.uninstall();
  },
  // For tests:
  createRosterGate,
  createHold,
  apiClient,
  messages,
  LOGIN_MS,
  LINK_MS,
};
