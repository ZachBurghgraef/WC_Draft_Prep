// When a scrimmage ends, sends it to the API, so the site's Battle page can show both Coaches what
// each Pokémon did. Nothing about it is shown here, and nobody saves it: the API only holds the stats
// in memory until the page picks them up (Zach, 2026-12-27). So one that can't be sent isn't kept for
// later either.
//
// CommonJS, and copied into dist/server/chat-plugins/, like wcd-roster-login.js.
"use strict";

const { leagueApi } = require("./wcd-league-api.js");

// Our own format, and Showdown's with the same rules.
const SCRIMMAGE_FORMATS = ["gen9wcdraftscrimmage", "gen9draft"];

const api = leagueApi();

async function onBattleEnd(battle, _winnerId, [p1, p2]) {
  if (!SCRIMMAGE_FORMATS.includes(battle.format.split("@@@")[0])) return;
  try {
    await api.reportScrimmage({ p1, p2, spectator_view: battle.room.getLog(0) });
  } catch (err) {
    console.log(`[wcd-scrimmage-stats] could not send a scrimmage: ${err.message}`);
  }
}

module.exports = { handlers: { onBattleEnd } };
