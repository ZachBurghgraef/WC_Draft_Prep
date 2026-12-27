# One place for draft costs and what's allowed

The planner, pick panel, Tera Captain picker and trade form each work out what a Pokémon costs and
whether a **Coach** may take it. They will share one set of rules on the site. The API still has the
final say.

## Decided

- The planner blocks a second forme of a Pokémon already on the board, as the **Draft** does (Zach,
  2026-12-26). The pick panel and trade form do too.
- A planner board marks its **Tera Captains** and saves them. The planner holds them to the
  **Season's** limits: how many, and their points together (Zach, 2026-12-26).
- The planner refuses a Pokémon that leaves too few points to fill the **Roster**, by the **Draft's**
  rule (Zach, 2026-12-26).
- A saved board that stops being allowed stays as it was saved, and says what's wrong. Nothing is
  removed: it may have been allowed under the rules of its time (Zach, 2026-12-26).
- The site and the API are tested against one shared list of example cases, `shared/draft-rules.json`,
  and browser tests follow a **Coach** through the planner, the **Draft** and a trade (Zach,
  2026-12-26).
- The shared rules take the **Season's** own settings and **Tier List**, never the defaults.

## Comparing two Pokémon

The planner compares two Pokémon without adding either, such as Rotom-Wash and Rotom-Mow (Zach,
2026-12-26). It shows cost, typing, base stats, the key moves each gets, and the open board with each
one: points left, whether the **Draft** would allow it, and the attacking types the team takes
differently.

- If either Pokémon is on the board, it is swapped for the other. Otherwise each is added.
- A planned **Tera Captain** keeps its captain price. The other Pokémon costs its normal price,
  unless it only fits as a captain.
- It shows trade-offs by color and shape, with as little text as it can: red on the left for what
  leaves, green on the right for what comes, and bars for base stats (Zach, 2026-12-27). A sign, an
  arrow or hidden text always says the same as the color.
- On the free agent trade page, pointing at a **Free Agent** shows a short overview of the swap in a
  bar that stays in view, and choosing one opens the full comparison over half the screen (Zach,
  2026-12-27). More weaknesses are red even though the number goes up.
- Key moves are the strongest attack of each type, and the moves and abilities for setup, pivoting,
  hazards, status, recovery and momentum.
- Weaknesses come from typing alone, like the rest of the planner, so Levitate isn't counted.

What the knowledge graph could add is open: `docs/research-questions.md`.

## Elsewhere

An **Admin** can correct a **Season's** rules once all its **Drafts** are finished (ADR 0015).
