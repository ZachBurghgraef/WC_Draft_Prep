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

## Next, as its own change

Compare two Pokémon in the planner without adding both. It shows cost, typing, base stats, the key
moves each gets, and how points left and the team's weaknesses change after a swap (Zach,
2026-12-26). So the shared rules must be able to answer for a board with one Pokémon swapped for
another. What the knowledge graph could add is open: `docs/research-questions.md`.

## Still open

- What happens to a saved board that stops being allowed.
- Whether the site and the API are tested against one shared list of example cases.
