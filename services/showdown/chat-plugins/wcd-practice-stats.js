// When a practice Battle ([Gen 9] Draft) ends, shows everyone in it what each Pokémon did, like the
// page a Match gets on the site. Nothing is saved (Zach, 2026-12-27): the API works the stats out
// and forgets them, and they're sent to the people in the room without going into the room's log.
// So they're gone once someone closes the battle or reloads.
//
// It shows no Sets: a practice Battle isn't a Match, so what it didn't reveal stays private.
//
// CommonJS, and copied into dist/server/chat-plugins/, like wcd-roster-login.js.
"use strict";

const { leagueApi, Refused } = require("./wcd-league-api.js");

const PRACTICE_FORMAT = "gen9draft";

const messages = {
  title: "Practice stats",
  notSaved: "These aren't saved. They're gone when you close this battle.",
  legend: "Damage is in % of a Pokémon's full HP. Indirect KOs come from poison, hazards and the like.",
  unavailable: "The league site didn't answer, so there are no stats for this practice battle.",
  unreadable: "There are no stats for this practice battle.",
};

const kosOf = (p) => p.kos + p.indirect_kos;

function outcome({ winner, margin }, names) {
  if (!winner) return "It's a tie";
  return `${names[winner]} beat ${names[winner === "p1" ? "p2" : "p1"]} by ${margin}`;
}

/** The stats as HTML the official client accepts. `html` is a template tag that escapes values. */
function statsHtml(stats, names, html) {
  const row = (p) => {
    const kos = p.indirect_kos ? `${kosOf(p)} (${p.indirect_kos} indirect)` : kosOf(p);
    const name = html`<td>${p.species}${p.fainted ? " (fainted)" : ""}</td>`;
    return p.switches_in
      ? `<tr>${name}${html`<td>${kos}</td><td>${p.damage_dealt}%</td><td>${p.damage_taken}%</td>`}</tr>`
      : `<tr>${name}<td colspan="3">never came in</td></tr>`;
  };
  const team = (side) => {
    const rows = stats.pokemon
      .filter((p) => p.side === side)
      .sort((a, b) => kosOf(b) - kosOf(a) || b.damage_dealt - a.damage_dealt)
      .map(row);
    return (
      html`<tr><th>${names[side]}</th><th>KOs</th><th>Dealt</th><th>Took</th></tr>` + rows.join("")
    );
  };
  return (
    html`<div class="infobox"><strong>${messages.title}: ${outcome(stats, names)}</strong>` +
    `<div class="ladder"><table>${team("p1")}${team("p2")}</table></div>` +
    html`<small>${messages.legend}<br />${messages.notSaved}</small></div>`
  );
}

const api = leagueApi();

async function onBattleEnd(battle) {
  if (battle.format.split("@@@")[0] !== PRACTICE_FORMAT) return;
  const { room } = battle;
  const [p1, p2] = battle.players.map((p) => p.name);
  let shown;
  try {
    shown = statsHtml(await api.practiceStats(room.getLog(0)), { p1, p2 }, Chat.html);
  } catch (err) {
    console.log(`[wcd-practice-stats] no stats: ${err.message}`);
    shown = Chat.html`${err instanceof Refused ? messages.unreadable : messages.unavailable}`;
  }
  room.update(); // the end of the battle first
  room.send(`|raw|${shown}`); // not room.add, which would keep it in the log
}

module.exports = { handlers: { onBattleEnd } };
