Type: grilling
Status: resolved

# Default draft settings and pick timer expiry

## Question

What are the internal defaults an Admin gets without changing anything: Roster size (8 or 9), Point Budget, Pick Timer length? And when a Coach's Pick Timer runs out, what happens: auto-pick the Recommended Pick (once it exists) or the highest Point Value affordable Pokémon, skip the Coach, or pause the Draft?

## Answer (partial, 2026-12-20)

From ADR 0008 (Smogon Gen 9 Draft defaults): **Roster size 8**, **Point Budget 90**. Still open: Pick Timer length, and what happens when it runs out.

## Answer (2026-12-20)

- **Pick Timer: 5 minutes.**
- When it runs out, the Coach's turn is **skipped** and the Draft moves on.
- The skipped Pick is **deferred**: on the Coach's next turn, within that one 5-minute timer,
  they make a **Catch-up Pick** for the missed round as well as their current Pick.
- Assumed, to confirm: Pokémon taken by others in the meantime are gone; if a Coach misses
  again, owed Picks keep accumulating; an Admin can still pause the Draft.
- Open edge case: can a Coach make an owed Catch-up Pick early, before their next turn?
