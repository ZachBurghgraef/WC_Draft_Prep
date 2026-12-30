# A Match is decided by its Battle, read the same way from our server or a replay

Nobody types in who won or how many knockouts a Pokémon got. The **Battle Server** sends every finished **Battle** in the **Match** format to the API, for the **Match** it was started for. The API works out the result and stats from the **Spectator View**. A replay from the main Showdown site goes through the same reader, so an older **Match** and a new one count alike. What a replay can't give is the exact **Sets**: it shows only what was revealed (Zach, 2026-12-25).

- **Match or Scrimmage** is the format: `[Gen 9] WC Draft Match` counts, and `[Gen 9] WC Draft Scrimmage` and Showdown's own `[Gen 9] Draft` never do. The site says "scrimmage", so nobody takes one for a league **Match** (Zach, 2026-12-30). So two **Coaches** can play a **Scrimmage** in the week they meet. The site's Battle page still shows a **Scrimmage's** stats when it ends, never Showdown itself. They're never saved: the API holds them in memory until the page picks them up, for half an hour at most, and they go when the **Coach** leaves the page (Zach, 2026-12-27).
- **"Play this match" is the only way into a Match** on the **Battle Server** (Zach, 2026-12-30). The button on the **Match's** page gives a **Coach** a **Match Pass**. Before the Battle starts, the API checks that both hold one for the same **Match** and that their **Teams** fit that **Season's** **Rosters**; otherwise it doesn't start. The Battle Server sends the **Match** back with the result, so a pass changed meanwhile makes no difference.
- **The format file holds only what never changes in a Season:** the clauses. **Rosters**, League bans and **Tera Captains** are asked of the API for every **Team**, because an **Admin** or a **Free Agent Trade** can change them with no deploy.
- **Nothing is lost if the API is down.** The Battle Server writes a finished Battle to its own disk, sends it until the API has it, then deletes it. Being told twice saves it once.
- **The logs are in the database, compressed,** so the encrypted backups (ADR 0014) already cover them. A replay is about 2 KB, and a Battle with all three logs a few times that.
- **No people in them** (ADR 0013). Players become p1 and p2, chat is dropped, and rows point at **Coach Slots**. Deleting an account needs to touch none of it. Pokémon nicknames stay, because the log uses them to tell the Pokémon apart.
- **Seasons can overlap** (Zach, 2026-12-27). Creating a new Season doesn't end the old one: a Match left in it can still be played, by the old Season's Rosters and rules, until it has a result. When two Coaches have one left in both, only their Match Passes say which one a Battle is for.
- **Only the Schedule writes a result** (`schedule/deciding.py`). A Battle, a replay, an Admin and a missed Weekly Deadline all go through it, so finding the Match, keeping a Rivalry Week secret and refusing a second result are each written once.

## Considered Options

- Marking a Battle as a Match by who is playing and when. It would take a practice game for the real one.
- Working out the **Match** from the players and their **Teams**, which came first. **Coaches** like the same Pokémon, so two could bring the exact same **Teams** two **Seasons** in a row.
- Log files beside the database, the earlier plan. They'd need their own backups, and the two could disagree.
- Checking the **Roster** in a format file made for each Coach. It would need a reload after every trade.

## Consequences

- Upgrading Showdown can change how a log line looks. `services/api/tests/battles/recorded_battle.json` is a real Battle from our server; `services/showdown/tests/end-to-end.test.ts` can record it again.
- Gen 9 doesn't use Dynamax Levels, so the Battle Server uses them to tell the simulator who isn't a Tera Captain. A format for another generation needs another way.
