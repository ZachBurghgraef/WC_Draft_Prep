# WC Draft League

A site for running a Pokémon draft league for a small invite-only group: drafting rosters,
scheduling and playing league battles, and learning from them.

## League structure

**League**:
An invite-only group of **Coaches** who play **Seasons** together under one set of rules.
_Avoid_: Group, server, community

**Season**:
One run of a **League**: each **Pool** has a **Draft**, then a **Schedule** of **Matches**, then standings. The newest is the current one; **Matches** left in an older one can still be played.
_Avoid_: Split, split season

**Pool**:
A group of **Coaches** within a **Season** who draft together on one board; the same Pokémon can be drafted once in each **Pool**. A **Coach** is in one **Pool** per **Season**, and all **Pools** share the **Tier List** and rules. **Coaches** from different **Pools** can still meet in a **Match** if the **Schedule** says so.
_Avoid_: Division, conference, bracket

**Coach**:
A person in a **League** who drafts a **Roster** and plays its **Matches**.
_Avoid_: Player (reserve for the two sides of a single **Battle**), user, manager

**Admin**:
A **Coach** who can change **League** settings, the **Tier List**, the **Schedule** and invites.
_Avoid_: Commissioner, mod, host

**Sign-up**:
A **Coach** asking to play in a **Season**. It names no **Pool**: an **Admin** accepts it by putting them in one, or declines it. It ends then, or when the **Coach** takes it back.
_Avoid_: Registration, application, join request

**Coach Slot**:
A place for one **Coach** in a **League**, created by an **Admin**. Claimed by whoever signs in with Discord through its **Invite Link**; an Admin slot makes its holder an **Admin**.
_Avoid_: Seat, roster slot (a **Roster** holds Pokémon, not people), spot

**Invite Link**:
A one-time link from an **Admin**, tied to one **Coach Slot**, that is the only way to create an account and join a **League**. Expires after 7 days.
_Avoid_: Referral, signup code

**Battle Pass**:
Permission for the network a **Coach** is on to reach the **Battle Server** for 12 hours, given when they open it from the site.
_Avoid_: Allowlist entry, IP ban/unban

**Format**:
The battle ruleset a **Season** is played in; the default is Gen 9 6v6 singles.
_Avoid_: Tier, ruleset, metagame (when meaning the ruleset)

## Drafting

**Draft**:
The event where **Coaches** take turns making **Picks** to build their **Rosters**.
_Avoid_: Auction, selection

**Snake Draft**:
A **Draft** whose pick order reverses every round (1→N, then N→1).
_Avoid_: Serpentine draft

**Pick**:
One **Coach** taking one Pokémon onto their **Roster** during a **Draft**.
_Avoid_: Selection, claim

**Pick Timer**:
The time limit a **Coach** has to make a **Pick** in a live **Draft**.
_Avoid_: Clock, shot clock

**Skipped Pick**:
A **Pick** a **Coach** didn't make before their **Pick Timer** ran out; the **Draft** moves on without them.
_Avoid_: Missed turn, timeout, auto-pick

**Catch-up Pick**:
A **Skipped Pick** made later, on the **Coach's** next turn alongside their current **Pick**, never sooner. Several can be owed at once; after the last round, **Coaches** who still owe some keep getting turns.
_Avoid_: Make-up pick, deferred pick

**Tier List**:
The list giving every draftable Pokémon its **Point Value** and its price as a **Tera Captain**, shared by all of a **Season's** **Pools**; starts from Smogon's Gen 9 draft values or the last **Season's** list, and **Admins** can edit it until a **Draft** starts, and correct it once every **Pool's Draft** is finished.
_Avoid_: Point list, price list

**Point Value**:
The cost of drafting a Pokémon, taken from the **Tier List**.
_Avoid_: Price, cost, tier

**Point Budget**:
The total **Point Value** a **Coach** may spend on their **Roster**.
_Avoid_: Salary cap, points

**Roster**:
All the Pokémon a **Coach** drafted for a **Season**, typically 8 or 9.
_Avoid_: Team (a **Team** is the 6 brought to one **Battle**), draft board, box

**Tera Captain**:
One of the two **Roster** Pokémon a **Coach** chooses as the only ones allowed to Terastallize, when making the **Pick** or after the **Draft**. Each costs its captain price, from the **Tier List**, instead of its **Point Value**; a Pokémon without one can't be a Tera Captain. After the **Draft** a **Coach** may change two, and replacing one dropped in a **Free Agent Trade** is free.
_Avoid_: Tera user, captain

**Free Agent**:
A draftable Pokémon on no **Roster** in the **Coach's** **Pool** in the current **Season**.
_Avoid_: Undrafted, waiver

**Free Agent Trade**:
A **Coach** swapping a Pokémon on their **Roster** for a **Free Agent**; allowed up to five times in the first half of a **Season**. Made before a week's **Weekly Deadline** it counts in that week, and after it from the next week.
_Avoid_: Pickup, transaction, waiver claim

**Star**:
A high-**Point Value** Pokémon a **Roster** is built around, usually the first **Pick**.
_Avoid_: All-star, ace, carry

**Synergy**:
How much two or more Pokémon on a **Roster** make each other stronger: offensively (hitting what the others can't) and defensively (resisting what the others are weak to). Scored as in `.scratch/recommender/spec.md`.
_Avoid_: Chemistry, fit

**Recommended Pick**:
The single **Pick** the site suggests to a **Coach** on their turn.
_Avoid_: Suggestion, auto-pick

## Playing

**Schedule**:
Which **Coaches** play each other in which week of a **Season**; entered by an **Admin**, who can start from a round robin.
_Avoid_: Fixtures, calendar (the calendar on the Event Board shows **Events**)

**Rivalry Week**:
A week whose matchups stay hidden from **Coaches** until that week begins.
_Avoid_: Mystery week, secret week

**Event**:
Something with a date on the Event Board: a post by an **Admin**, a **Draft**, a deadline or an agreed **Match** time.
_Avoid_: Announcement, reminder

**Catch-up Week**:
One extra week after the last scheduled week of a **Season** for finishing postponed **Matches**.
_Avoid_: Bye week, makeup week, overtime

**Match**:
A scheduled meeting of two **Coaches** in a **Season**, played as one **Battle** (best of one), whose result counts toward standings.
_Avoid_: Game, set, series

**Match Pass**:
What a **Coach** gets by pressing "Play this match" on a **Match's** page: it says which **Match** their next **Battle** in the league format is for. Both **Coaches** need one for the same **Match**.
_Avoid_: License, code, ticket (the one that opens the **Battle Server** to a network)

**Match Window**:
The ±5 hours around a **Match's** agreed time in which both **Coaches** must show up; if the **Battle** doesn't happen inside it, the **Match** is **Postponed**.
_Avoid_: Grace period, check-in window

**No-show**:
A **Coach** who doesn't use the **Battle Server** during the **Match Window** and didn't say on the site that they'd be late or can't make it; **Admins** see an alert until the **Match** is decided. It has no penalty of its own.
_Avoid_: No-call no-show, absence, ghosting

**Weekly Deadline**:
The day of each week, counted from the day it starts, and the time by which **Coaches** must enter **Availability** or agree a **Match** time or a **Postponement**; set by **Admins**, and 11:59 PM Eastern on the fourth day unless they change it. Not a deadline for playing the **Match**: that happens in what's left of the week.
_Avoid_: Cutoff, due date

**Availability**:
The times after a week's **Weekly Deadline** at which a **Coach** says they can play their **Match**. Only that **Coach** sees them, and they're deleted when the week is over.
_Avoid_: Schedule (means the season's pairings), free times

**Postponement**:
Moving a **Match** to the next week, agreed before the **Weekly Deadline**, or automatic when **Availabilities** don't overlap or the **Match Window** passes without a **Battle**; there's no limit on how many times, but after more than two an **Admin** may force a **Forfeit**.
_Avoid_: Extension, reschedule, delay

**Forfeit**:
Losing a **Match** without playing, by missing the **Weekly Deadline** without a **Match** time, or by an **Admin** forcing it after more than two **Postponements**; it counts as a loss and −3 **Differential** for them, and a win and +3 for the opponent. Giving up during the **Battle** isn't one: that loses by the winner's Pokémon left.
_Avoid_: DQ, default

**Double Forfeit**:
A **Match** both **Coaches** **Forfeit**; each takes a loss and a −3 **Differential**.
_Avoid_: Double loss, void

**Differential**:
A **Coach's** Pokémon KO'd on the opponent's **Team** minus their own Pokémon KO'd, summed over **Matches**; a 6v6 win with 2 Pokémon left is +2 for the winner and −2 for the loser.
_Avoid_: KO margin, diff, point differential

**Battle**:
One Pokémon Showdown battle between two **Teams**.
_Avoid_: Game, fight

**Scrimmage**:
A **Battle** on the **Battle Server** that doesn't count, against another **Coach**, in a format of its own.
_Avoid_: Practice battle, friendly, scrim (in writing)

**Team**:
The 6 Pokémon from a **Roster** brought to one **Battle**, each with a **Set**.
_Avoid_: Roster, lineup, squad

**Set**:
One Pokémon's moves, item, ability, EVs, nature and Tera type.
_Avoid_: Build, spread (a spread is only the EVs)

**Pin**:
An offensive matchup outcome, such as a guaranteed knockout, that one Pokémon's **Set** forces and the other can't get around; borrowed from chess.
_Avoid_: Trap (trapping stops a switch), hard counter, wall (a **Pin** is never defensive)

**Closed Team Sheet**:
The rule that a **Coach** sees an opponent's **Roster** before a **Match** but not their **Sets**; the default for 6v6 singles. Once the **Match** ends, both **Coaches'** full **Sets** are open to the whole **League**.
_Avoid_: Hidden team, closed sheets (as a verb phrase)

**Battle Server**:
The league's own Pokémon Showdown server where **Battles** are played.
_Avoid_: Showdown (means the main public server), sim server

## Watching and learning

**Full Log**:
The record of a **Battle** with every hidden detail: full **Sets**, exact HP, every choice and the random seed.
_Avoid_: Omniscient log, server log, input log (only part of it)

**Spectator View**:
The record of a **Battle** as an onlooker saw it each turn: revealed information only.
_Avoid_: Public log, replay (a replay is a way of watching it)

**Live Calc**:
Damage ranges shown to spectators during a **Battle**, and to everyone in its replay; never to its two players while it's live.
_Avoid_: Calc panel, helper

**Win Bar**:
A display of each side's estimated chance to win the **Battle**, like a chess evaluation bar; spectators see it live, everyone sees it in the replay.
_Avoid_: Eval bar, win meter, prediction

**CPU Sparring**:
Practice **Battles** against a computer player using a real opponent's **Roster**.
_Avoid_: Bot battle, AI match, NPC battle

**Bluff**:
A play that leads the opponent to believe something false about a **Team** or **Set**.
_Avoid_: Mind game, fake-out (a move name)
