// When a practice Battle ([Gen 9] Draft) ends, sends it to the API, so the site's Battle page can
// show both Coaches what each Pokémon did. Nothing about it is shown here, and nobody saves it: the
// API only holds the stats in memory until the page picks them up (Zach, 2026-12-27). So a Battle
// that can't be sent isn't kept for later either.
//
// CommonJS, and copied into dist/server/chat-plugins/, like wcd-roster-login.js.
"use strict";

const { leagueApi } = require("./wcd-league-api.js");

const PRACTICE_FORMAT = "gen9draft";

const api = leagueApi();

async function onBattleEnd(battle, _winnerId, [p1, p2]) {
  if (battle.format.split("@@@")[0] !== PRACTICE_FORMAT) return;
  try {
    await api.reportPractice({ p1, p2, spectator_view: battle.room.getLog(0) });
  } catch (err) {
    console.log(`[wcd-practice-stats] could not send a practice battle: ${err.message}`);
  }
}

module.exports = { handlers: { onBattleEnd } };
