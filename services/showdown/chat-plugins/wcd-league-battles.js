// League Matches on the Battle Server. For Battles in the Match format (config/custom-formats.js):
//
// - Before one, it asks the API whether the Coach may bring that Team (their Roster, League bans),
//   and marks who may Terastallize.
// - When one starts, it says in the battle room whether it counts, and for which week.
// - When one ends, it sends the API everything: the Full Log, the Spectator View, both exact Teams
//   and the input log, which holds the seed and every choice. The API decides the Match.
//
// A finished Battle is written to disk first and deleted once the API has it, so none is lost if
// the API is down or this server restarts. The files hold Showdown names and chat, which the API
// takes out (ADR 0013), so they aren't kept longer than needed.
//
// CommonJS, and copied into dist/server/chat-plugins/, like wcd-roster-login.js, which explains the
// WCD_API_URL and WCD_BATTLE_SERVER_KEY settings.
"use strict";

const fs = require("node:fs");
const path = require("node:path");

const MATCH_FORMAT = "gen9wcdraftmatch";
const QUEUE = "logs/wcd-battles"; // in the volume that outlives the container
const RETRY_MS = 60 * 1000;
const KEEP_REFUSED_MS = 14 * 24 * 60 * 60 * 1000;

const messages = {
  customRules: "League matches can't have custom rules. Use [Gen 9] Draft for practice.",
  unavailable:
    "The league site didn't answer, so we couldn't check your team. Try again in a minute, or use " +
    "[Gen 9] Draft for practice.",
  rejected: (problems) =>
    `Your team can't play a league match:\n\n- ${problems.join("\n- ")}\n\n` +
    "Use [Gen 9] Draft for practice.",
  counts: (week) =>
    `This is your week ${week} match. The result, stats and both teams' sets go to the league ` +
    "site when it ends.",
  doesNotCount: (why) => `This battle won't count: ${why}`,
  cannotTell: "The league site didn't answer. If this is your match, it will still be saved.",
  saved: "Saved to the league site.",
  notSaved: (why) => `Not saved to the league site: ${why}`,
  willRetry: "The league site didn't answer. The battle is kept here and will be sent again.",
};

/** The API refused, and asking again won't help. */
class Refused extends Error {
  constructor(status, detail) {
    const { code = "", message = `the league site answered ${status}.` } = detail || {};
    super(message);
    this.code = code;
  }
}

function apiClient({
  apiUrl = process.env.WCD_API_URL || "http://api:8000",
  key = process.env.WCD_BATTLE_SERVER_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  const call = async (path, body) => {
    if (!key) throw new Error("WCD_BATTLE_SERVER_KEY is not set");
    const res = await fetchImpl(`${apiUrl.replace(/\/$/, "")}/battle-server${path}`, {
      method: body ? "POST" : "GET",
      headers: { "X-WCD-Battle-Server-Key": key, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return res.json();
    const { detail } = await res.json().catch(() => ({}));
    // 401 is a wrong key: ours to fix, so keep the Battle and try again.
    if (res.status >= 500 || res.status === 401) throw new Error(`answered ${res.status}`);
    throw new Refused(res.status, detail);
  };
  return {
    checkTeam: (name, team) => call("/team-check", { name, team }),
    nextMatch: (p1, p2) => call(`/match?${new URLSearchParams({ p1, p2 })}`),
    report: (battle) => call("/battles", battle),
  };
}

const forCheck = ({ name, species, ability, item, moves }) => ({
  species: species || name,
  ability,
  item,
  moves,
});

/** A Set as the API stores it. Only a Tera Captain's Tera Type means anything. */
const forReport = (set) => ({
  ...forCheck(set),
  nature: set.nature,
  evs: set.evs,
  ivs: set.ivs,
  level: set.level,
  tera_type: set.dynamaxLevel === 0 ? null : set.teraType,
});

/** Everything about a finished Battle, for the API. `log(channel)` is 0 for spectators, -1 for all. */
function reportOf({ roomid, playerIds, startedAt, endedAt, inputLog, log, unpack }) {
  const teams = {};
  for (const line of inputLog) {
    const [, side, options] = /^>player (p[12]) (.*)$/.exec(line) || [];
    if (side) teams[side] = unpack(JSON.parse(options).team).map(forReport);
  }
  return {
    room_id: roomid,
    format_id: MATCH_FORMAT,
    p1: playerIds[0],
    p2: playerIds[1],
    teams,
    started_at: new Date(startedAt).toISOString(),
    ended_at: new Date(endedAt).toISOString(),
    spectator_view: log(0),
    full_log: log(-1),
    input_log: inputLog.join("\n"),
  };
}

/** Finished Battles waiting for the API, one file each. */
function createQueue({ dir, send, log, now = Date.now }) {
  const sending = new Set();

  function add(report) {
    fs.mkdirSync(dir, { recursive: true });
    // Named by time, so they're sent in the order they were played.
    const file = `${Date.parse(report.ended_at)}-${report.room_id}.json`;
    const whole = path.join(dir, file);
    fs.writeFileSync(`${whole}.part`, JSON.stringify(report));
    fs.renameSync(`${whole}.part`, whole); // never half a file, even if the server dies here
    return file;
  }

  /** "saved", "waiting" or the reason it was refused. */
  async function deliver(file) {
    if (sending.has(file)) return "waiting";
    sending.add(file);
    const whole = path.join(dir, file);
    try {
      await send(JSON.parse(fs.readFileSync(whole, "utf8")));
      fs.unlinkSync(whole);
      return "saved";
    } catch (err) {
      log(`${file}: ${err.message}`);
      if (!(err instanceof Refused)) return "waiting";
      // Not a Match, so there's nothing to keep. Anything else could be our bug: keep it a while.
      if (err.code === "not-a-match") fs.unlinkSync(whole);
      else fs.renameSync(whole, `${whole}.refused`);
      return err.message;
    } finally {
      sending.delete(file);
    }
  }

  async function retry() {
    if (!fs.existsSync(dir)) return;
    for (const file of fs.readdirSync(dir).sort()) {
      if (file.endsWith(".json")) {
        if ((await deliver(file)) === "waiting") return; // the API is still away
      } else if (file.endsWith(".refused") && now() - parseInt(file) > KEEP_REFUSED_MS) {
        fs.unlinkSync(path.join(dir, file));
      }
    }
  }

  return { add, deliver, retry };
}

/** Wraps Showdown's team check: a Match also needs a Team the API accepts. */
function checkTeams({ Ladder, Teams, checkTeam, log }) {
  const original = Ladder.prototype.prepBattle;
  Ladder.prototype.prepBattle = async function (connection, ...args) {
    const [format, customRules] = this.formatid.split("@@@");
    const isMatch = format.toLowerCase().replace(/[^a-z0-9]/g, "") === MATCH_FORMAT;
    if (isMatch && customRules) {
      connection.popup(messages.customRules);
      return null;
    }
    const ready = await original.call(this, connection, ...args);
    if (!ready || !isMatch) return ready;
    const team = Teams.unpack(ready.settings.team);
    let answer;
    try {
      answer = await checkTeam(ready.userid, team.map(forCheck));
    } catch (err) {
      log(`could not check a team: ${err.message}`);
      connection.popup(messages.unavailable);
      return null;
    }
    if (answer.problems.length) {
      connection.popup(messages.rejected(answer.problems));
      return null;
    }
    // Read by the format's onBegin. Set for everyone, so a Coach can't set it themselves.
    team.forEach((set, i) => (set.dynamaxLevel = answer.may_tera.includes(i) ? 10 : 0));
    ready.settings.team = Teams.pack(team);
    return ready;
  };
  return () => (Ladder.prototype.prepBattle = original);
}

const escape = (text) =>
  text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replaceAll("|", "&#124;");

function say(room, text) {
  // An HTML line, so it isn't part of the battle or anyone's chat.
  room.add(`|raw|<div class="broadcast-blue">${escape(text)}</div>`).update();
}

const log = (msg) => console.log(`[wcd-league-battles] ${msg}`);
const api = apiClient();
const queue = createQueue({ dir: QUEUE, send: api.report, log });
let stopCheckingTeams = () => {};
let retrying = null;

async function onBattleCreate(battle, playerIds) {
  if (battle.format !== MATCH_FORMAT) return;
  battle.wcdStartedAt = Date.now(); // on the battle, so `/hotpatch chat` doesn't forget it
  try {
    say(battle.room, messages.counts((await api.nextMatch(...playerIds)).week_number));
  } catch (err) {
    const refused = err instanceof Refused;
    say(battle.room, refused ? messages.doesNotCount(err.message) : messages.cannotTell);
  }
}

// Showdown calls this just before it lets go of the input log, so everything is read at once.
async function onBattleEnd(battle, _winnerId, playerIds) {
  if (battle.format !== MATCH_FORMAT || !battle.inputLog) return;
  const { room } = battle;
  const endedAt = Date.now();
  const file = queue.add(
    reportOf({
      roomid: room.roomid,
      playerIds,
      startedAt: battle.wcdStartedAt || endedAt,
      endedAt,
      inputLog: battle.inputLog,
      log: (channel) => room.getLog(channel),
      unpack: (team) => Teams.unpack(team),
    }),
  );
  const outcome = await queue.deliver(file);
  if (outcome === "saved") say(room, messages.saved);
  else say(room, outcome === "waiting" ? messages.willRetry : messages.notSaved(outcome));
}

module.exports = {
  handlers: { onBattleCreate, onBattleEnd },
  start() {
    const { Ladders, Teams } = globalThis;
    stopCheckingTeams = checkTeams({ Ladder: Ladders.Ladder, Teams, checkTeam: api.checkTeam, log });
    void queue.retry();
    retrying = setInterval(() => void queue.retry(), RETRY_MS);
  },
  destroy() {
    stopCheckingTeams();
    clearInterval(retrying);
  },
  // For tests:
  Refused,
  apiClient,
  checkTeams,
  createQueue,
  reportOf,
  messages,
  MATCH_FORMAT,
};
