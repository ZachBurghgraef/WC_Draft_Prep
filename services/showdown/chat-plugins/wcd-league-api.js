// The Battle Server's one link to the league API: the address, the shared key, the timeout, and
// telling "no answer" from "refused". wcd-roster-login.js,
// wcd-league-battles.js and wcd-practice-stats.js ask through it.
//
// Every call resolves with the API's answer, or fails in one of two ways:
// - Refused: the API understood and said no. Asking again won't help.
// - any other error: no usable answer (down, slow, a crash, or a wrong key, which is ours to fix).
//
// shared/battle-server-api.json has an example of each call, checked here and by the API.
//
// Showdown loads every .js file in this folder as a chat plugin, this one too, but it exports
// nothing that Showdown looks for.
//
// Settings (environment):
//   WCD_API_URL            the API, e.g. http://api:8000 on the Compose network
//   WCD_BATTLE_SERVER_KEY  shared key the API expects; with none set, every call fails
"use strict";

const TIMEOUT_MS = 10 * 1000; // a finished Battle is the biggest thing sent

class Refused extends Error {
  constructor(status, detail) {
    const { code = "", message = `the league site answered ${status}.` } = detail || {};
    super(message);
    this.status = status;
    this.code = code;
  }
}

function leagueApi({
  apiUrl = process.env.WCD_API_URL || "http://api:8000",
  key = process.env.WCD_BATTLE_SERVER_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  const call = async (path, body) => {
    if (!key) throw new Error("WCD_BATTLE_SERVER_KEY is not set");
    const res = await fetchImpl(`${apiUrl.replace(/\/$/, "")}/battle-server${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        "X-WCD-Battle-Server-Key": key,
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (res.ok) return res.json();
    if (res.status >= 500 || res.status === 401) throw new Error(`the API answered ${res.status}`);
    const { detail } = await res.json().catch(() => ({}));
    throw new Refused(res.status, detail);
  };

  return {
    /** May this name be on the Battle Server? "admitted", "pending" (a link to confirm) or "refused". */
    async checkAdmission(userid) {
      const { admitted, pending } = await call(`/admission/${encodeURIComponent(userid)}`);
      return admitted === true ? "admitted" : pending === true ? "pending" : "refused";
    },
    /** The Coach this name now belongs to, or null for a bad code. */
    async confirmLink(userid, code) {
      try {
        return (await call("/showdown-link", { name: userid, code })).coach;
      } catch (err) {
        if (err instanceof Refused && err.status === 422) return null;
        throw err;
      }
    },
    /** What stops this Team from playing, and which places in it may Terastallize. */
    checkTeam: (name, team) => call("/team-check", { name, team }),
    /** The Match these two are about to play. */
    nextMatch: (p1, p2) => call(`/match?${new URLSearchParams({ p1, p2 })}`),
    /** A finished Battle. */
    report: (battle) => call("/battles", battle),
    /** What each Pokémon did in a practice Battle. The API keeps none of it. */
    practiceStats: (spectatorView) => call("/practice-stats", { spectator_view: spectatorView }),
  };
}

module.exports = { leagueApi, Refused };
