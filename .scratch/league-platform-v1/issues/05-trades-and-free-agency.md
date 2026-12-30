Type: grilling
Status: resolved

# Trades and free agency during a Season

## Question

Can Coaches trade Pokémon with each other or swap with undrafted ones during a Season? If so, how many times and under what Point Budget rules? (If not in v1, say so and it goes to Out of scope.)

## Answer (2026-12-20)

- **Free Agent Trades:** each Coach gets up to **five** during the **first half of the Season**:
  drop a Pokémon from their Roster and pick up an undrafted one.
- **No Coach-to-Coach trades.**
- Assumed: the Roster must still fit the Point Budget after the swap; a dropped Pokémon returns
  to the free-agent pool; Tera Captain rules still apply. "First half" = the first half of the
  Schedule's weeks, rounded down.

## As built (2026-12-24)

- An Admin sets the limit (default five) and the last day for trades. With no last day, trades stay
  open. The Schedule will fill the day in once it exists (M4).
- The dropped Pokémon can be picked up again by anyone in the Pool, including the Coach who dropped it.
  That uses another trade.
- Dropping a Tera Captain opens that place, and the Coach can name another.
- The draft board keeps showing the Draft. An Admin can't undo a Pick once the Pool has a trade.
- A trade can't be undone. The Pokémon change hands at once: the dropped one is a Free Agent, and nobody
  else can take the new one.
- **When it counts (Zach, voice call 2026-12-27; until then it was always at once):** a trade made in
  the first half of a week counts in that week, and one made in the second half counts from the next
  week. "Half" is the week's Weekly Deadline (Zach, voice call 2026-12-30). A Tera Captain who is traded away
  late stays one until the trade starts, and whoever replaces them starts then too.
  Outside the Schedule's weeks, a trade counts at once.
- A Tera Captain counts at its captain price. Dropping one gives that price back, the new Pokémon
  comes in at its normal price, and naming a new captain has to fit the Point Budget.

## Tera Captain changes (Zach, voice call 2026-12-30)

- Changing a Tera Captain after the Draft works like a Free Agent Trade, with **its own limit of two** per
  Coach. The whole League sees each change.
- Replacing a Tera Captain who was dropped in a Free Agent Trade is **free**.
- An Admin sets both, the number and whether that replacement is free, in the Season's settings.

As built, with our own choices where Zach hasn't said:

- Each newly named captain is one change, so replacing both at once uses both.
- Filling a place a Coach never used in the Draft is free. Taking a captain off without naming another
  is free too, but naming someone in that place later uses a change.
- A change after the Weekly Deadline counts from the next week, and changes stop after the last day for
  trades. Free ones are still allowed then, so nobody is left without a captain.
- Reopening the Draft starts the count again.
