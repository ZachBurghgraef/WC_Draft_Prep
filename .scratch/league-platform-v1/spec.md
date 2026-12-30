Status: draft (open questions are tickets in `map.md`; publish with `ready-for-agent` once they're resolved)

# League platform v1

## Problem Statement

Joining a Pokémon draft league is intimidating. Newcomers to Pokémon don't know where to start,
and Showdown players who are new to drafting don't know how to build a **Roster** or prepare
for a fixed opponent. Running a **League** today means juggling spreadsheets for the **Tier List**
and **Draft**, Discord for scheduling, manual result reporting, and pasted replay links, with
no shared place to prepare or learn.

## Solution

One invite-only website where a small **League** (12 to 30 people) runs a whole **Season**:
admins set up the league and invite **Coaches**, everyone drafts live in a **Snake Draft** with a
**Pick Timer**, an admin enters the **Schedule** (a round robin can be the starting point), and
**Battles** are played on the league's own **Battle Server**, embedded in the site, with results
recorded automatically. Coaches prepare with a draft planner and a prep sheet for each opponent.
Spectators watch with a **Live Calc**. A fixed **Roster** shrinks the space a new player must learn
compared with the ladder, and the site makes that advantage easy to use.

The draft recommender, **CPU Sparring** and **Win Bar** are a separate, later spec
(`../auxiliary-v1/spec.md`); this spec is the core that must work first.

## User Stories

### Access

1. As an **Admin**, I want to create a **League**, so that my group has its own space.
2. As an **Admin**, I want to generate an **Invite Link**, so that only people I choose can join.
3. As an invited person, I want to create an account from the **Invite Link** by signing in with Discord, so that I can join without a new password.
4. As a visitor without an invite, I want to see a landing page explaining the league, so that I know what this is and that I need an invite.
5. As a visitor without an account, I want every feature page to send me to sign in, so that league data stays private.
6. As a **Coach**, I want to link my Showdown username to my account, so that I can log in to the **Battle Server**.
7. As a **Coach**, I want the **Battle Server** to turn away anyone not on a **Roster**, so that strangers can't join league battles.

### League and season setup

8. As an **Admin**, I want to choose the **Format** for a **Season**, so that rules match what we play (default and only option at launch: Gen 9 6v6 singles).
9. As an **Admin**, I want to start from a default **Tier List** following Smogon's Gen 9 Draft format, so that I don't enter hundreds of **Point Values** by hand.
10. As an **Admin**, I want to edit any Pokémon's **Point Value** or ban it, so that the list matches our league's rules.
11. As an **Admin**, I want to set the **Point Budget**, **Roster** size and **Pick Timer** length, or leave the defaults, so that setup is quick but flexible.
12. As an **Admin**, I want to set or randomize the draft order, so that the **Draft** starts fairly.

### Draft prep

13. As a **Coach**, I want a draft planner where I add candidate Pokémon and see their **Point Values** against my **Point Budget**, so that I can plan a legal **Roster**.
14. As a **Coach**, I want the planner to show my team's weaknesses and resistances per attacking type, so that I can spot holes before the **Draft**.
15. As a **Coach**, I want to save several planner boards, so that I can compare plans.
16. As a newcomer, I want plain explanations of terms like **Star**, coverage and **Synergy** where they appear, so that I learn while planning.

### Live draft

17. As a **Coach**, I want to name my two **Tera Captains** after the **Draft**, within their 28-point limit, so that I know which Pokémon can Terastallize.

18. As a **Coach**, I want a live draft room that shows the board, whose turn it is and the **Pick Timer**, so that I can follow the **Draft** in real time.
19. As a **Coach**, I want to make my **Pick** from the remaining Pokémon I can afford, so that I can't make an illegal pick.
20. As a **Coach**, I want the order to reverse each round, so that the **Snake Draft** is fair.
21. As a **Coach**, I want to see every **Roster** and remaining budget as the draft goes, so that I can react to others' picks.
22. As a **Coach**, I want a 5-minute **Pick Timer** that skips my turn when it runs out, so that the **Draft** never stalls.
23. As a **Coach** whose turn was skipped, I want to make my **Catch-up Pick** together with my next **Pick** in that turn's timer, so that I still end with a full **Roster**.
24. As an **Admin**, I want to pause, resume or undo a **Pick**, so that I can fix mistakes and disconnects.
25. As a **Coach**, I want my planner boards visible beside the draft room, so that I can follow my plan.

### Free agency

26. As a **Coach**, I want to swap a Pokémon on my **Roster** for a **Free Agent** in the first half of the **Season**, so that I can fix a weak pick.
27. As a **Coach**, I want the site to enforce my limit of five **Free Agent Trades** and my **Point Budget**, so that swaps stay fair.
    I also want two changes of **Tera Captain** after the **Draft**, and a free replacement for one I trade away.
28. As a **Coach**, I want to see every **Free Agent Trade** in the league, so that I can prepare for opponents' new Pokémon.

### Schedule and results

29. As an **Admin**, I want to start from a generated round robin, so that I don't build a full **Schedule** by hand.
30. As an **Admin**, I want to enter my own **Schedule** instead, so that I can follow a custom plan.
31. As a **Coach**, I want to see my upcoming **Matches** and opponents by week, so that I know who to prepare for.
32. As a **Coach**, I want to see every agreed **Match** time in the **League**, so that I can watch other **Battles** live.
33. As a **Coach**, I want results of **Battles** on the **Battle Server** recorded automatically, so that nobody reports scores by hand.
34. As a **Coach**, I want standings that update as results come in, ranked by wins, then **Differential**, then head to head, so that I see where I stand.
35. As an **Admin**, I want to correct or enter a result manually, so that I can handle forfeits and disputes.
36. As an **Admin**, I want to force a **Forfeit** on a **Coach** once their **Match** has been postponed more than twice, so that endless **Postponements** can't stall the **Season**.

### Match scheduling

37. As an **Admin**, I want to set the **Weekly Deadline** day and time when I set up the **Season** (prefilled with 11:59 PM Eastern on the week's fourth day) and change it later in the admin panel, so that it fits our group.
38. As a **Coach**, I want to enter my **Availability** for the week, so that the site can find a time for my **Match**.
39. As a **Coach**, I want the site to propose a time from both **Availabilities**, so that we don't negotiate by hand.
40. As a **Coach**, I want to agree a different time with my opponent directly, so that we can play whenever suits us.
41. As a **Coach**, I want a reminder before the **Availability** deadline, so that I don't forfeit by accident.
42. As a **Coach**, I want to request a **Postponement** of my **Match** to the next week before the deadline when our **Availabilities** don't work, so that we can still play it.
43. As a **Coach**, I want our **Match** postponed automatically when our **Availabilities** don't overlap, with both of us prompted for next week's **Availability**, so that we don't have to arrange it by hand.
44. As a **Coach**, I want up to 5 hours either side of our agreed time to show up, with the **Match** postponed if we don't play inside that **Match Window**, so that small delays don't cost a **Forfeit**.
45. As a **Coach**, I want to flag on the site that I'll be late or can't make it, so that I'm not counted as a **No-show**.
46. As an **Admin**, I want to be notified when a **Coach** is a **No-show**, so that I can step in.
47. As a **Coach**, I want a **Catch-up Week** after the regular **Season** to finish postponed **Matches**, so that results still count.
48. As an **Admin**, I want any **Match** still unplayed after the **Catch-up Week** sent to me to decide or force a **Forfeit**, so that the **Season** can close.
49. As a **Coach**, I want an opponent who misses the deadline to **Forfeit** automatically, giving me the win and +3 **Differential**, so that I'm not stuck waiting.
50. As an **Admin**, I want a **Double Forfeit** recorded when neither **Coach** enters **Availability**, so that each takes a loss and a −3 **Differential**.

### Battles

51. As a **Coach**, I want to play my **Match** from the site's battle page, with the official Showdown client embedded, so that I stay on the site.
52. As a **Coach** on Safari or strict privacy settings, I want an open-in-new-tab button, so that I can still log in and play.
53. As a **Coach**, I want my opponent's **Roster** beside the embedded battle, so that I have my prep at hand.
54. As a **Coach**, I want the **Battle Server** to accept only **Teams** drawn from my **Roster**, so that league rules are enforced automatically.

### Prep sheet

55. As a **Coach**, I want a prep sheet for this week's opponent with their **Roster** and speed tiers, so that I can plan the **Match**.
55a. As a **Coach**, I want the matchup facts tab to find the **Pins** between my **Roster** and my opponent's, never built from their real **Sets**, and show whose STAB types cover the other team, so that I know which outcomes a certain **Set** would force and who is a general threat (`../player-skill/spec.md`).
56. As a **Coach**, I want my real **Sets** hidden from my opponent before and during our **Match**, so that **Closed Team Sheets** are respected.
57. As a **Coach**, I want damage calcs prefilled from both **Rosters**, so that I don't build each matchup by hand.
58. As a **Coach**, I want to see which of their Pokémon threaten my **Roster** most, so that I know what to plan around.

### Spectating and replays

59. As a spectator, I want to watch a live league **Battle** on the site, so that I can follow the league.
60. As a spectator, I want a **Live Calc** next to the battle, so that I understand what each side can do.
61. As a **Coach** in a **Battle**, I must never see the **Live Calc** for my own battle, so that it isn't outside assistance.
62. As a **Coach**, I want every league **Battle** saved with its **Full Log** and **Spectator View**, so that it can be replayed and analysed later.
63. As a **Coach**, I want to rewatch past league **Battles** on the site, so that I can learn from them.
64. As a **Coach**, I want the replay of my own **Battle** to show the **Live Calc** the spectators saw, so that I can review my decisions afterwards.
65. As a **Coach**, I want basic per-Pokémon stats from my **Battles** (KOs, damage, switches), so that I can see what worked.

## Implementation Decisions

- **Modules:** website (Next.js, TypeScript); Python API with a job runner and the knowledge graph; **Battle Server** (pinned `pokemon-showdown` plus our overlay of formats and plugins); Postgres. See ADRs 0002, 0003, 0005.
- **Pokémon data** comes only from Showdown's packages (ADR 0001). **Point Values** and bans are league data layered on top.
- **Default ruleset** is Smogon's Gen 9 Draft format (ADR 0008): 8 Pokémon, 90 points, two **Tera Captains** (28 points max), Showdown's `[Gen 9] Draft` clauses, no ties, unreleased SV items banned, plus our own bans on Last Respects, Shed Tail and Moody. Every value is a per-**League** setting.
- **Formats** are data on a **Season**, never hard-coded; only Gen 9 6v6 singles ships, and it is the default.
- **Draft engine:** a server-authoritative state machine (order, current pick, timer deadline, owed **Catch-up Picks**, rosters, budgets). Default **Pick Timer** 5 minutes; expiry records a **Skipped Pick** owed on the **Coach's** next turn with live updates to every client in the draft room. Async drafting must fit later without a rewrite.
- **Schedule:** entered by an **Admin** per **Pool** (matchups across **Pools** are allowed), optionally from a generated round robin; a **Rivalry Week** stays hidden until it begins (`../site-structure/spec.md`).
- **Free agency:** up to five **Free Agent Trades** per **Coach** in the first half of the **Season**, within the **Point Budget**; no **Coach**-to-**Coach** trades. Changing a **Tera Captain** has its own limit of two, and replacing one dropped in a trade is free.
- **Standings:** wins, then **Differential**, then head to head. **Coaches** still level after the regular weeks who never met play a face-off **Match**, then the top four play semifinals and a final (`issues/04-standings-tiebreakers.md`).
- **Match:** best of one. Scheduling is availability-based: each **Coach** enters **Availability**, the site proposes a time from the overlap or the pair picks one; missing the **Weekly Deadline** (Admin-set, default 11:59 PM Eastern on the week's fourth day; it governs **Availability** only, and the **Match** is played at the time scheduled from it) is a **Forfeit** (loss and −3 **Differential**; the opponent gets the win and +3), both missing is a **Double Forfeit**. A **Postponement** to the next week is allowed only if made before the deadline, and happens automatically when the two **Availabilities** don't overlap (both **Coaches** are then prompted for next week). A **Match** not played within its **Match Window** (±5 hours of the agreed time) is also postponed; a **No-show** (absent without warning, detected from **Battle Server** logins) notifies the **Admins**. A **Catch-up Week** follows the last scheduled week; anything still unplayed goes to an **Admin**. There is no limit on repeated **Postponements**, but after more than two an **Admin** may force a **Forfeit**.
- **Battle Server overlay:** a custom format that validates **Teams** against the **Coach's Roster**; a login plugin that admits only roster usernames (ADR 0007); a recording plugin that saves the **Full Log**, input log and **Spectator View** and reports the result to the API.
- **Battle page:** embedded official client with open-in-new-tab fallback (ADR 0004).
- **Live Calc:** `@smogon/calc` in the browser, fed by the **Spectator View**, **Roster** data and likely **Sets** from OU; the site hides it from both participants while the **Battle** is live and shows it to everyone in the replay.
- **Closed Team Sheets** (default for 6v6 singles): the site never shows a **Coach** an opponent's real **Sets** before the **Match** ends; the prep sheet shows no **Sets**, neither likely ones from usage stats nor ones used in earlier **Matches**. The matchup facts tab shows the **Pins** that possible **Sets** create for both **Rosters**, never the opponent's real ones. Once the **Match** ends, stats based on real **Sets** and the **Full Log**, with both **Coaches'** complete **Sets**, are open to everyone in the **League** (Zach, 2026-12-22).
- **Auth:** account creation only through an **Invite Link**; sign-in with Discord.

## Testing Decisions

- Test external behaviour only: given inputs at a module's public seam, check outputs and state, never internals.
- **Draft engine:** the highest seam. Feed it a league setup and a sequence of picks and timeouts; assert order, **Skipped Picks** and **Catch-up Picks**, legality, budgets and final **Rosters**. Pure logic, no UI.
- **Schedule generator:** every pair meets the right number of times, nobody plays twice in a week.
- **Match scheduler:** given two **Availabilities** and a deadline, assert the proposed time, **Postponement**, **Forfeit** and **Double Forfeit** outcomes.
- **Battle Server plugins:** run real battles through the simulator with fixed seeds; assert team validation, login filtering and recorded logs and results.
- **Live Calc visibility:** a participant never receives it; a spectator does.
- **Prior art:** the knowledge graph tests and the API tests in the scaffold (fixture data in, behaviour out).

## Out of Scope

- Draft recommender, **CPU Sparring**, **Win Bar** (see `../auxiliary-v1/spec.md`).
- Bluff scoring, counterfactual sims and team-vs-team strength models.
- Async drafting.
- Formats other than Gen 9 6v6 singles.
- **Coach**-to-**Coach** trades.
- Several leagues per site or public sign-up.
- Our own copy of the Showdown client or a custom battle screen.

## Further Notes

- Design reference: the dark, dense prep workspace of pokemondraftlab.com. For matchup prep it is also the model for what to show (`../matchup-prep/spec.md`). No copying.
- Deploys of the **Battle Server** must happen only between **Battles**.
