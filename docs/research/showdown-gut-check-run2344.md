# Gut check: one strong player's Showdown draft history (Run2344)

A quick look at whether public Showdown draft replays can serve as ground truth for judging the
recommender, and what has to be controlled for (see "Player skill in the recommender" in
[`research-questions.md`](../research-questions.md)). Data pulled 2026-12-21 from the public replay
search; charts drawn 2026-12-25 from the same 35 replays.

## The short version

- **Player:** Run2344, Gen 9 OU rating 1721 over about 2,081 ladder games, one of the most active
  Gen 9 Draft players in the public replays.
- **Games:** 35 public draft replays from 2026-08-10 to 2026-12-18. 25 Gen 9 Draft (17-8) and 10
  NatDex Draft (6-4), so **23-12, a 66% win rate**. Games ran 12 to 71 turns, median 28.
- **Teams:** 15 different sets of six. The Gen 9 Draft ones were reused for 2 to 6 games against
  repeat opponents, so these look like league matches played on Showdown. The NatDex ones changed a
  Pokémon or two most weeks.
- **Rating over time:** not available. Draft replays carry no rating and the draft ladders are
  essentially empty. The second chart below uses each opponent's best rating on *other* ladders
  instead, taken today, not at game time.
- **Usable?** Yes for teams, results and turn-by-turn events. For skill only through other ladders.
  A replay shows the six Pokémon brought, not the drafted roster or its point values.

## Season overview

![Cumulative win rate and each opponent's rating, game by game](img/showdown-gut-check/01-season-overview.png)

The win rate settles around 60 to 66% after about ten games. Wins and losses are spread across
opponent ratings from about 1,200 to 1,770: 11-5 against opponents whose best rating is under 1,500
and 12-6 against those above. One player and 35 games can't separate skill from team strength, which
is the point of the player-skill question.

### Teams used

Letters match the bands in the chart. Records are for that exact six.

| Team | Format | Record | The six brought |
| --- | --- | --- | --- |
| A | NatDex | 1-0 | Archaludon, Barraskewda, Dragalge, Forretress, Kilowattrel, Pelipper |
| B | NatDex | 1-0 | Archaludon, Dragalge, Golduck, Kilowattrel, Pelipper, Tapu Lele |
| C | NatDex | 1-0 | Claydol, Frosmoth, Iron Crown, Ninetales-Alola, Raging Bolt, Ursaluna-Bloodmoon |
| D | NatDex | 0-1 | Archaludon, Barraskewda, Dragalge, Floatzel, Forretress, Pelipper |
| E | Gen 9 | 1-2 | Abomasnow, Alcremie, Coalossal, Dragalge, Drifblim, Thwackey |
| F | NatDex | 0-1 | Claydol, Frosmoth, Iron Crown, Ninetales-Alola, Raging Bolt, Scovillain |
| G | NatDex | 1-0 | Claydol, Espeon, Frosmoth, Iron Crown, Ninetales-Alola, Scovillain |
| H | NatDex | 1-1 | Arctozolt, Feraligatr, Iron Crown, Ninetales-Alola, Raging Bolt, Ursaluna-Bloodmoon |
| I | Gen 9 | 2-2 | Coalossal, Electrode-Hisui, Glastrier, Gothitelle, Porygon2, Sableye |
| J | NatDex | 1-0 | Arctozolt, Claydol, Feraligatr, Iron Crown, Ninetales-Alola, Raging Bolt |
| K | Gen 9 | 5-0 | Eiscue, Lurantis, Meowstic, Minior, Primeape, Smeargle |
| L | NatDex | 0-1 | Claydol, Espeon, Feraligatr, Iron Crown, Raging Bolt, Ursaluna-Bloodmoon |
| M | Gen 9 | 3-2 | Bastiodon, Carkol, Drifblim, Lucario, Thwackey, Wigglytuff |
| N | Gen 9 | 5-1 | Bastiodon, Carkol, Dusclops, Sceptile, Thwackey, Wigglytuff |
| O | Gen 9 | 1-1 | Bellossom, Haunter, Komala, Muk, Piloswine, Spiritomb |

The NatDex teams are variations on one roster (Iron Crown, Raging Bolt, Ninetales-Alola, Claydol and
friends), which is what you'd expect from picking six out of a larger drafted roster each week. A
replay never shows the Pokémon left on the bench.

## Every match, turn by turn

![Each match as Run2344's HP lead over the opponent, with KOs and Tera marked](img/showdown-gut-check/02-every-match.png)

Each panel is one match. The line is Run2344's total team HP minus the opponent's, in percentage
points of a full team (+100 means the opponent's team is wiped and Run2344's is untouched). Triangles
are KOs, dotted lines are Terastallizations. A Pokémon that hasn't come out yet counts as full HP.

## Three matches in detail

Each chart shows both teams' HP and Pokémon left, with every KO, Tera, entry hazard and big stat boost
labelled at the turn it happened.

### Comeback: 2026-12-09 vs 0007hergy0007 (won in 30 turns)

![Comeback win: down three Pokémon by turn 11, then six KOs in a row](img/showdown-gut-check/03-match-comeback.png)

Run2344 lost three Pokémon by turn 11 without taking one back. Bastiodon then set up (+2 Defense
three times), Terastallized to Bug on turn 20, and the opponent's team fell six in a row. The deepest
deficit of any win.

### Longest: 2026-09-25 vs Maddy24 (lost in 71 turns)

![71-turn loss with only one KO scored](img/showdown-gut-check/03-match-longest.png)

A slow game: Toxic Spikes and Stealth Rock early, both sides even on HP until about turn 35, then
Run2344's Pokémon went down one at a time while scoring a single KO. Very long games are a small share
(only 3 of 35 went past 45 turns), but they weigh heavily if a metric counts per turn.

### Closest loss: 2026-10-19 vs PigsPigsPigsPigs (lost in 30 turns)

![Close loss decided by the last Pokémon](img/showdown-gut-check/03-match-closest-loss.png)

Run2344 led 6-3 on Pokémon at turn 15 and still lost 5-6 on the last trade. The opponent's team in
this rivalry beat Run2344 twice in three meetings.

## Which events go with winning?

![HP lead by turn, wins against losses](img/showdown-gut-check/04-lead-by-turn.png)

| Event | Games | Run2344 won |
| --- | --- | --- |
| Run2344 scored the first KO | 16 | 12 (75%) |
| Opponent scored the first KO | 19 | 11 (58%) |
| Ahead on Pokémon left at turn 20 | 10 | 10 (100%) |
| Level on Pokémon at turn 20 | 7 | 3 (43%) |
| Behind on Pokémon at turn 20 | 12 | 4 (33%) |
| Ahead on HP at turn 10 | 16 | 10 (63%) |
| Behind on HP at turn 10 | 19 | 13 (68%) |
| Run2344 set the first entry hazard | 13 | 7 (54%) |
| Opponent set the first entry hazard | 10 | 6 (60%) |

Turn 20 counts only the 29 games that reached it. Run2344 Terastallized in 25 games, at a median of
turn 14; opponents did in 27, at a median of turn 13.

What this suggests, with only one player and 35 games:

- The two sides stay close for the first 10 to 15 turns, and HP early on says almost nothing about the
  result. Pokémon left around turn 20 says a lot more. A live win bar or any turn-level metric should
  expect that early turns are noise.
- Scoring the first KO helps, but Run2344 still won most games where the opponent struck first.
  That fits a skill gap: a strong player recovers from a bad start more often.

## What this means for using Showdown draft data

- **Skill isn't in the data.** No rating on draft replays, so skill has to come from each player's
  other ladders (current values, possibly a different kind of play) or be fitted from results across
  many players (Elo or Glicko on the draft games themselves).
- **Rosters aren't in the data.** Only the six brought. Judging a drafted roster needs the league's
  own sheet, or reconstructing it from several weeks of replays for the same team.
- **Selection.** Only replays someone chose to upload are searchable, and weaker players may play
  fewer games and leave (Zach's attrition point, logged in `research-questions.md`). Across all public
  Gen 9 Draft replays over six weeks, 227 of 571 players appear only once.
- **Events are rich.** Every KO, Tera, hazard, boost and HP change is in the log with its turn, so
  replays work well for per-coach battle metrics and for testing a win bar, even where they're weak
  for judging rosters.

## Method and caveats

- Replays from `replay.pokemonshowdown.com/search.json` (user `run2344`, formats `gen9draft` and
  `gen9natdexdraft`) and each replay's `.json` log. Opponent ratings from
  `pokemonshowdown.com/users/<id>.json`: the best rating on any ladder with 20 or more games.
- HP comes from the spectator view, so it's in percent. Team HP is the average over six slots with
  unrevealed Pokémon at 100%. Within a turn, events are spaced by their order in the log.
- Two games ended in a forfeit (2026-09-16 win, 2026-11-22 loss). They're counted as normal results.
- "Big stat boost" means a single boost of +2 or more, such as Swords Dance, or an ability like Steam
  Engine.
- One player is an anecdote, not a sample. This is a check on what the data can tell us, not a
  finding about draft.
- The raw parsed replays and the throwaway scripts that drew these charts are in the project files
  under `research/showdown-gut-check/`, not in the repo.
