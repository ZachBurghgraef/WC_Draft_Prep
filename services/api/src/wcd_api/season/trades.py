"""The rules of Free Agent Trades, with no clock, database or network.

After the Draft, a Coach may drop a Pokémon from their Roster and take one nobody in their Pool
has. The Draft's own record never changes: a Roster is what was drafted with the trades applied in
order.

A trade made before a week's Weekly Deadline counts in that week, and a later one from the next.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass

from wcd_api.season.draft import Draftable, DraftError, Pick, points_spent

Rosters = Mapping[int, Sequence[Pick]]


@dataclass(frozen=True)
class Trade:
    slot_id: int
    dropped: str  # species id
    added: str
    points: int  # what the added one costs
    dropped_captain: bool = False


def after_trades(drafted: Rosters, trades: Iterable[Trade]) -> dict[int, list[Pick]]:
    """Every Roster now. The new Pokémon takes the place of the one it replaced."""
    rosters = {slot: list(roster) for slot, roster in drafted.items()}
    for t in trades:
        rosters[t.slot_id] = [
            Pick(t.slot_id, t.added, t.points) if p.species_id == t.dropped else p
            for p in rosters[t.slot_id]
        ]
    return rosters


def check_trade(
    rosters: Rosters,
    slot_id: int,
    drop: str,
    add: str,
    *,
    pool: Mapping[str, Draftable],
    captains: Collection[str],
    captain_prices: Mapping[str, int],
    budget: int,
    used: int,
    limit: int,
) -> Trade:
    """The trade, if these Rosters allow it.

    `captains` are this Coach's Tera Captains, and `used` is how many trades they have already made.
    The new Pokémon is not a captain, whoever it replaces.
    """
    if slot_id not in rosters:
        raise DraftError("other-pool", "You aren't in this pool.")
    if used >= limit:
        raise DraftError("no-trades-left", f"You've used all {limit} of your free agent trades.")
    kept = [p for p in rosters[slot_id] if p.species_id != drop]
    if len(kept) == len(rosters[slot_id]):
        raise DraftError("not-on-roster", "The Pokémon you drop has to be on your roster.")
    entry = pool.get(add)
    if entry is None:
        raise DraftError("not-draftable", "That Pokémon isn't allowed this season.")
    if any(p.species_id == add for roster in rosters.values() for p in roster):
        raise DraftError("taken", "Someone in this pool already has that Pokémon.")
    if entry.species in {pool[p.species_id].species for p in kept if p.species_id in pool}:
        raise DraftError("same-species", "You already have another forme of that Pokémon.")
    left = budget - points_spent(kept, captains, captain_prices)
    if entry.points > left:
        raise DraftError(
            "over-budget", f"That costs {entry.points} points and you'd have {left} to spend."
        )
    return Trade(slot_id, drop, add, entry.points, dropped_captain=drop in captains)
