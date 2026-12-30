# Seasons belong to Coach Slots, and a Draft is a list of what happened

Everything a **Season** stores about its **Coaches** (**Pool**, draft order, **Picks**, **Tera Captains**) points at the **Coach Slot**, never at the Coach. A Coach who leaves or deletes their account (ADR 0013) takes nothing out of the Season: the slot keeps its **Roster**, and whoever claims it next carries on. So none of it needs to be covered by `AccessStore._forget`. Planner boards and **Sign-ups** are the exception. They were the Coach's own, so opening a slot deletes them.

A **Draft** is stored as its rules plus a list of **Picks** and **Skipped Picks**. Whose turn it is, who owes **Catch-up Picks**, every Roster and every budget are worked out from that list each time (`services/api/src/wcd_api/season/draft.py`), so they can't disagree, and undo is dropping the last entry. A Draft is at most a few hundred entries, so working it out again is instant.

The clock runs on the server. The API checks timers every second, and again before every pick, so a browser's clock can't matter. If a timer ran out more than a minute ago, the API itself was down, and the Coach gets a fresh timer instead of a Skipped Pick.

The draft room's page keeps one request open that the API answers as soon as anything changes, or after 25 seconds, and then asks again. Browsers still never talk to the API directly.

The **Tier List** and rules are copied into each Season, so changing them for a new Season leaves old ones as they were. They're fixed from the first Pool's Draft until every Pool's is finished, because a new price could make a finished Pick illegal while others are still picking.

Once every Draft is finished, an **Admin** may correct them, in the current Season or a past one (Zach, 2026-12-26; until then they stayed fixed for good). Past Seasons may have been played under other rules than the site was given. A correction never changes a Roster: one that no longer fits says why (`services/api/src/wcd_api/season/fit.py`). Picks keep the points paid for them, and Tera Captains cost what the Tier List says now. Each Draft keeps the Roster size it was run with, because the turns are worked out from it.

A **Roster** is worked out the same way, from the Draft, the **Free Agent Trades** and the **Tera Captains**, in one place (`services/api/src/wcd_api/season/rosters.py`). Ask `SeasonStore.roster` for one Coach's in one Season, since Seasons can overlap. It has two sides: the Roster they play with this week, and the one with every trade made, because a trade after the **Weekly Deadline** counts from the next week (Zach, 2026-12-27). Changes of Tera Captain are recorded and timed the same way (`season/captains.py`). When a trade starts is settled when it's made, so changing the Schedule or the deadline later never takes back a trade that already counts.

## Considered Options

- WebSockets for the draft room. Vercel's free plan can't hold them, and going straight to the API would mean giving browsers the session token that ADR 0007 keeps in a cookie they can't read.
- Asking for the room every second or two. Simpler still, but it's slower to show a Pick and makes far more requests over a two-hour Draft.
- Storing each Roster, budget and turn as columns and updating them. Undo would have to reverse every one of them correctly.
