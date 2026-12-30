# League platform v1

## Destination

`spec.md` (and `../auxiliary-v1/spec.md`) with no open questions, ready to publish with
`ready-for-agent` and break into tickets with `/to-tickets`.

## Notes

- Use `GLOSSARY.md` vocabulary and respect `docs/adr/`.
- Grilling tickets: call the Skill tool for "grilling" and "domain-modeling"; Zach answers.
- Priority: core league platform first; recommender, CPU Sparring and Win Bar are auxiliary.
- Ship one clear option per helper first, then nuanced alternatives after launch.

## Decisions so far

- Mission: lower the skill floor for Pokémon newcomers and for Showdown players new to drafting.
- Scale and money: 12 to 30 people, unfunded, $0 hosting (ADR 0005).
- Access: invite-only at the site and the Battle Server (ADR 0007); Coaches sign in with Discord ([Sign-in method behind the Invite Link](issues/08-sign-in-method.md)).
- Battles: own Battle Server in the first build, no fork (ADR 0003), embedded official client (ADR 0004).
- Default ruleset = Smogon's Gen 9 Draft format, Admin-editable: 8 Pokémon, 90 points, two Tera Captains (28 points max), best of one, no ties, unreleased SV items banned, plus league bans on Last Respects, Shed Tail and Moody (ADR 0008).
- Draft: live Snake Draft, 5-minute Pick Timer; expiry skips the turn and the Coach makes a Catch-up Pick on their next turn ([Default draft settings and pick timer expiry](issues/01-default-draft-settings.md)); async later. Default Point Values imported from the most recent Smogon Gen 9 draft pool ([Map Smogon tiers to Point Values](issues/12-tier-to-point-mapping.md); [Which community Tier List to start from](issues/02-starting-tier-list.md)).
- Team sheets: closed for 6v6 singles; opponents see Rosters, not Sets, until the Match ends, when both Coaches' full Sets open to the whole League ([Open or closed team sheets](issues/06-team-sheets.md)).
- Formats: several supported by design; launch and default Format is Gen 9 6v6 singles ([Match format, deadlines and unplayed Matches](issues/03-match-format.md), partial).
- Pools, site sections and landing page: see `../site-structure/spec.md`.
- Schedule: Admin-entered, optionally starting from a round robin, with hidden Rivalry Weeks; results recorded automatically.
- Matches: best of one. Coaches enter availability and the site matches a time (or they pick one); no availability by the deadline is a forfeit, both missing is a double forfeit; a Match can be postponed a week if decided before the deadline ([Match format, deadlines and unplayed Matches](issues/03-match-format.md)).
- Free agency: up to five Free Agent Trades per Coach in the first half of the Season; no Coach-to-Coach trades; two Tera Captain changes, with a free replacement for one traded away ([Trades and free agency during a Season](issues/05-trades-and-free-agency.md)).
- Scheduling details: Weekly Deadline for Availability (Admin-set, default Sunday 11:59 PM Eastern), ±5-hour Match Window, unlimited Postponements with Admin forced Forfeit after more than two, No-show alerts, forfeit = loss and −3 (opponent +3), Catch-up Week at season end ([Forfeit penalties and scheduling edge cases](issues/13-forfeits-and-scheduling-edge-cases.md)).
- Standings: wins, then Differential, then head to head, then a face-off if they never met; top four play semifinals and a final ([Standings and tiebreakers](issues/04-standings-tiebreakers.md)).
- Spectating: Live Calc and Win Bar for spectators only while live; everyone sees them in the replay ([Live Calc and Win Bar visibility after a Battle](issues/09-spectator-aids-after-the-battle.md)).
- CPU Sparring: any opponent's Roster, defaulting to this week's opponent ([Who a Coach can spar against](issues/10-cpu-sparring-access.md)).
- Recommender, CPU Sparring, Win Bar v1 rules: see `../auxiliary-v1/spec.md`.

## Not yet specified

- How a proper Synergy metric is defined (its own future spec, with a glossary pass).
- Async drafting design.
- Several recommendation styles; team building from 8 or 9 picks; model-driven battler; trained win model.
- Bluff scoring, counterfactual sims, team-vs-team strength (needs Full Logs to exist first).
- Knowledge graph explorer features for onboarding.

## Out of scope

- Coach-to-Coach trades.
- Public sign-up and several leagues per site.
- A custom battle screen (`@pkmn/client`) for now.
- Paid hosting while the league stays this size.
