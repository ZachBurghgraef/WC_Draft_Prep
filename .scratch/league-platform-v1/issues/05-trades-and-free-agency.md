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
- A trade takes effect at once and can't be undone.
- A Tera Captain counts at its captain price. Dropping one gives that price back, the new Pokémon
  comes in at its normal price, and naming a new captain has to fit the Point Budget.
