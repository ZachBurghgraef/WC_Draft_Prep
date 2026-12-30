// The league's own formats. Showdown reads dist/config/custom-formats.js next to its formats.js;
// the Docker image copies this file there (ADR 0003: overlay, no fork).
//
// A Match is played in "[Gen 9] WC Draft Match". A Scrimmage has a format of its own with the same
// clauses, so it's never taken for a Match.
//
// What depends on the League (Rosters, League bans, Tera Captains) isn't here. An Admin can change
// those, so chat-plugins/wcd-league-battles.js asks the API about each Team. It tells the simulator
// who may not Terastallize by setting their Dynamax Level, which Gen 9 doesn't use, to 0.
//
// CommonJS, like the chat plugins.
"use strict";

// Standard Draft allows what the banlist takes out.
const CLAUSES = {
  mod: "gen9",
  searchShow: false,
  tournamentShow: false,
  rated: false,
  ruleset: ["Standard Draft", "Min Source Gen = 9"],
  banlist: ["Unreleased", "CAP"],
};

const mayTera = (pokemon) => pokemon.set.dynamaxLevel !== 0;

exports.Formats = [
  { section: "WC Draft League" },
  {
    name: "[Gen 9] WC Draft Match",
    desc: 'Counts as your league match. Press "Play this match" on the league site first.',
    ...CLAUSES,
    onBegin() {
      for (const pokemon of this.getAllPokemon()) {
        if (!mayTera(pokemon)) pokemon.canTerastallize = null;
      }
    },
    // Tera preview, for Tera Captains. Showdown's own shows a Tera Type for the whole Team.
    onTeamPreview() {
      for (const side of this.sides) {
        const captains = side.pokemon
          .filter((p) => p.canTerastallize)
          .map((p) => `<psicon pokemon="${p.species.id}" /><psicon type="${p.teraType}" />`);
        this.add("raw", `${side.name}'s Tera Captains: ${captains.join(" / ") || "none"}`);
      }
    },
  },
  {
    name: "[Gen 9] WC Draft Scrimmage",
    desc: "Doesn't count, and nobody checks your roster or your Tera Captains.",
    ...CLAUSES,
  },
];
