Status: draft (open questions at the end)

# Site structure

How people move through the site: the landing page, the sections, and what each one opens on.
From a conversation with Zach on 2026-12-23. **Decided** means Zach said so or agreed to it;
**Proposed** means it was suggested and not objected to, so it's cheap to change.

## Problem Statement

Most **Coaches** will spend their time preparing for **Matches**, but the site also runs a whole
**League**. Someone signing in should first see what is coming up, then find anything else in one
or two clicks, and always see the part of the league that is theirs.

## Sections

**Decided (Zach's sketch, 2026-12-25):** the pages nest under a main page with four sections. Where this differs from the
rest of the spec, this wins.

```text
Main page
├─ Event Board
│  └─ Drafting Time
│     └─ Draft Board
├─ Leagues
│  ├─ Sign up for the league → Drafting Time
│  ├─ Draft planner
│  ├─ Teams, schedule and standings
│  ├─ Prep sheet            → Practice ("Try it out")
│  ├─ Free agent trades     only for a Coach in a Draft
│  └─ Results: MVPs, stats, Replays
├─ Practice: Dumb AI, Experimental AI (to come)
└─ Learn
```

- **Decided (2026-12-25):** the draft planner and prep sheet go under Leagues. "Try it out" on the prep sheet takes the
  matchup to Practice.
- **Proposed:** the battle server link is under Leagues, and the knowledge graph under Learn. Neither is on the sketch.
- The header shows the four sections and, under it, the open section's pages. Both come from
  `apps/web/src/lib/site-map/sections.ts`, as does the main page.
- **Admin** stays a separate link that only **Admins** see, next to the account link.

What still waits for its data, and says so on the page: **Schedule**, standings, all of Results, posted **Events** and **Match** times, the calendar, and both practice opponents.

## Home

- **Decided:** anyone who isn't signed in sees only a sign-in page, with no **Events** or sections.
- **Decided (2026-12-25):** the first page a signed-in **Coach** sees is the main page: the four sections and the pages in
  them.
- **Decided:** the poster board of upcoming **Events** with a calendar is its own page, the Event Board, one click away.
  **Admins** post **Events**. The points below about posters apply there.
- **Decided:** one line at the top shows the coach's next step, such as entering **Availability**.
- **Decided:** selecting a **Match** offers a button straight to the spectator screen.
- **Proposed:** draft times, deadlines and agreed **Match** times appear on their own, so an
  **Admin** posts only extras. Every **Pool's** events show, with the viewer's own standing out.
- **Proposed:** the button follows the **Match**: disabled before it starts, "Watch live" during the
  **Battle**, "Watch the replay" after. The two players get a button to their own **Battle** instead
  and never the **Live Calc**.
- "Watch live" also has to let the viewer's network in to the **Battle Server** (PR 19), so it works
  only for signed-in **Coaches** and shouldn't need a second click.

## League

- **Decided (Zach, 2026-12-24):** the way in is Home, then Leagues, then the coach's current league. Once they
  have drafted, their **Roster** is already there, and the prep sheet uses it without any setup.
- **Proposed (built 2026-12-24):** the league page shows the coach's **Roster** with its **Tera Captains**, then every
  other finished **Roster**, with a link to prepare for each. Before the **Draft** it says what comes next. The
  weekly **Matches** and standings below come first once the **Season** has a **Schedule**.
- **Decided:** opens on this week's **Matches**, with standings beside them. Shows the coach's own
  **Pool** by default.
- **Proposed (built 2026-12-25):** the coach's own **Match** and **Pool** come first, and the other **Pools** follow on the same
  page. The other weeks are a click away. **Coaches** level on wins, **Differential** and head to head share a place.
- **Decided:** an MVP race tracks how each Pokémon does over the **Season**, as the league's old
  Excel sheets did.
- **Proposed:** rank by KOs minus faints, ties to more KOs. Show coach, **Matches** played, KOs, faints
  and movement since last week, with the top three on the opening screen. An indirect KO (poison,
  Stealth Rock) counts for the Pokémon that caused it. The sheets' own formula wins once Zach shares them.

## Draft

- **Decided (2026-12-25):** Drafting Time shows when each **Pool** drafts and leads to its Draft Board, which is the live
  draft and then the finished board. Tabs switch between the planner and the Draft Board at any time.
- **Decided:** what is happening now for that **Coach** comes first. The line on the main page does this: the planner before
  their **Draft**, the Draft Board during it, the prep sheet after.
- **Proposed:** planner boards are private to their **Coach**.

## Pools

- **Decided:** a **Season** can have several **Pools** of **Coaches**. Each **Pool** drafts at its own time
  on its own board, so the same Pokémon can be on one **Roster** in each **Pool**.
- **Decided:** a **Coach** is in one **Pool** per **Season**. All **Pools** share one **Tier List** and rules.
- **Decided:** every page shows a **Coach** their own **Pool** by default.
- **Proposed:** they can look at another **Pool's** board and standings but can't pick there. The API
  checks the **Pool** on every pick; hiding the button isn't enough.

- **Decided:** **Coaches** from different **Pools** can play each other. It depends on the **Season** and the
  **Schedule** the **Admin** enters.
- **Proposed (built 2026-12-25):** a **Match** between **Pools** counts in each coach's own **Pool** standings. Both coaches can
  have the same Pokémon, since each **Pool** drafts separately.

## Signing up for the League

- **Decided (Zach, 2026-12-25):** **Coaches** sign up to play in the league, and an **Admin** puts them in a **Pool**.
  (First asked as "approve who gets into a **Pool**"; Zach changed it the same day so that **Coaches** don't choose one.)
- **Proposed (built):** a **Sign-up** is for the current **Season**. A new **Season** starts with an empty Pool A. An **Admin** can
  also add someone who hasn't signed up. A **Coach** can take a **Sign-up** back, and a declined **Coach** can sign up again.
- **Proposed (built):** only **Admins** see who has signed up. Home tells them when someone is waiting.
- **Proposed:** an account still needs an **Invite Link**. Signing up without one would open the site to strangers.

## Season setup and matchups

- **Decided:** an **Admin** enters the matchups each **Season**. A full round robin isn't required.
- **Decided:** a **Rivalry Week** hides who plays whom until that week. The **Admin** picks those
  matchups too; there is no random draw.
- **Proposed:** weeks are entered per **Pool**, and an opponent can be picked from another **Pool**. The
  site can fill in a round robin to edit. It warns about a **Coach** with two **Matches**, none, or a repeat opponent, but still saves. A week can stay blank.
- **Proposed:** hidden matchups are revealed on Monday, after the **Weekly Deadline**. **Coaches** enter
  **Availability** without knowing their opponent, and the site proposes times after the reveal. Until
  then the API returns a hidden matchup only to **Admins**, and Prep stays locked for that week.

## Battles

- **Decided:** once a **Match** ends, both **Coaches'** full **Sets** are open to the whole **League**,
  including moves and items never revealed in the **Battle**. Before that they stay hidden
  (**Closed Team Sheet**). The prep sheet still doesn't show **Sets** used earlier (PR 16).
- **Proposed:** the coach's own **Match** on top, then live **Battles**, then replays filtered by player,
  Pokémon, week or **Pool**. A replay is available as soon as the **Match** ends, with stats, full **Sets**
  and the **Live Calc**.
- **Proposed (built 2026-12-26):** the replay plays on the **Match's** own page, above both teams' stats and **Sets**. It
  opens when asked for, so the page stays quick. Results link to it. Searching them isn't built yet.

## History

- **Decided:** a place to look back at past **Seasons** and at how players did across them.
- **Proposed:** one section with two tabs.
  - **Seasons:** champion, final standings, draft boards, final MVP race and replays.
  - **Players:** record, **Differential**, best finish, most-drafted Pokémon and record against each opponent.
- **Proposed:** all-time records on top. A finished **Season** moves here from League on its own.
- Seasons kept only in Excel show what the sheets recorded. Turn-by-turn stats need a saved replay or
  a **Battle** on our own server.

## Learn

- **Decided:** no set pathway. Learn is made of bite-sized scenarios.
- **Decided:** scenarios are played, not just read. Each one is a replay that pauses on text boxes: first the
  mistake happens, then it rewinds and the better play shows how much better the outcome is.
- **Proposed:** after the rewind the **Coach** picks the play. Another wrong pick plays out too, then rewinds again.
- **Proposed:** a scenario shows one situation, asks for one choice, and explains why each choice works
  or doesn't. It takes a minute or two. For example: your Heatran is facing Great Tusk; stay in, or
  switch to Corviknight? (Ground does four times damage to Heatran and none to Corviknight.)
- **Decided:** lessons come in two groups. **Battle strategy** covers battling fundamentals (switching, coverage,
  speed tiers and so on), then the four weathers and four terrains, including what they do for a team that
  isn't built around them. **Item uses** explains why certain items are better at certain things. The drafts
  are in `../learn/battle-strategy.md` and `../learn/items.md`.
- **Decided:** each topic gets one scenario, not a set of them.
- **Proposed:** scenarios can be taken in any order with nothing locked, each marked with who it suits (new to
  Pokémon, or new to drafting). Later topics include drafting to a budget and preparing for an opponent.
- **Proposed:** other pages link to the scenario that fits, such as the planner's weakness table.
- **Proposed:** also holds plain explanations of draft terms and the knowledge graph explorer.

## Practice

- **Decided:** a Dumb AI first (**CPU Sparring** v1, `../auxiliary-v1/spec.md`) and an Experimental AI later.
- **Built:** Practice shows the matchup from the prep sheet: both **Rosters** and the moves chosen this week. Battles can't
  start until M8.

## Testing Decisions

- A hidden matchup is never in an API response to a non-**Admin** before its reveal.
- A signed-out visitor to Home gets the sign-in page and no league data.
- A **Coach** can't pick in another **Pool's** **Draft**.
- A **Set** is never sent to anyone but its **Coach** before the **Match** ends, and is sent to any
  signed-in **Coach** after it.
- The next step on the main page is right before, during and after the coach's own **Pool** drafts.

## Open Questions

1. How do playoffs work with more than one **Pool**? The rest is settled in
   `../league-platform-v1/issues/04-standings-tiebreakers.md`.
2. How did the Excel sheets rank the MVP race, and which past stats can be imported? Waiting for Zach
   to share them.
3. After the hand-written first set, should new scenarios be made from real league **Battles**? They're open
   to everyone once the **Match** ends.
4. Can a **Coach** be in more than one **League**? The Leagues page lists all of theirs, but the planner, draft
   room and prep sheet use only the first, because the core spec has one **League** per site.
