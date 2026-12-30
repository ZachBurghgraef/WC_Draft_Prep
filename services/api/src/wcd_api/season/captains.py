"""The rules of changing Tera Captains after the Draft, with no clock, database or network.

They work like Free Agent Trades, with a limit of their own (Zach, 2026-12-30). Each newly named
captain is one change. Two kinds are free: filling a place the Coach never used, and replacing a
captain they dropped in a Free Agent Trade, unless the Season says that one counts. Taking a
captain off without naming another costs nothing, but naming someone in that place later does.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable, Sequence
from dataclasses import dataclass
from itertools import zip_longest

from wcd_api.season.draft import DraftError


@dataclass(frozen=True)
class CaptainChange:
    slot_id: int
    dropped: str | None  # species id; None: the place was empty
    added: str | None  # None: the place is left empty
    by_trade: bool = False  # a Free Agent Trade dropped them


@dataclass(frozen=True)
class CaptainCount:
    made: int  # changes that count against the limit
    free: int  # how many more the Coach can name for free


def before_changes(captains: Iterable[str], changes: Sequence[CaptainChange]) -> list[str]:
    """Who the captains were before these changes, which are in the order they were made."""
    then = list(captains)
    for change in reversed(changes):
        if change.added in then:
            then.remove(change.added)
        if change.dropped is not None and change.dropped not in then:
            then.append(change.dropped)
    return then


def count_changes(
    captains: Collection[str],
    changes: Sequence[CaptainChange],
    *,
    places: int,
    free_replacement: bool,
) -> CaptainCount:
    """What one Coach has used. `captains` are theirs after every change, `changes` all they made,
    `places` how many captains a Coach may have, and `free_replacement` whether one dropped in a
    trade can be replaced for free."""
    made, free = 0, max(0, places - len(before_changes(captains, changes)))
    for change in changes:
        if change.by_trade:
            free += free_replacement
        elif change.added is not None:
            if free:
                free -= 1
            else:
                made += 1
    return CaptainCount(made, free)


def check_changes(
    slot_id: int,
    before: Sequence[str],
    after: Sequence[str],
    count: CaptainCount,
    *,
    limit: int,
    trading_open: bool,
) -> list[CaptainChange]:
    """The changes that turn `before` into `after`, if this Coach may still make them. Free ones are
    allowed after the last day for trades too, so nobody is left without a captain."""
    dropped = [s for s in before if s not in after]
    added = [s for s in after if s not in before]
    cost = max(0, len(added) - count.free)
    if cost and not trading_open:
        raise DraftError("trades-closed", "Tera Captain changes are over for this season.")
    left = max(0, limit - count.made)
    if cost > left:
        raise DraftError(
            "no-captain-changes-left",
            f"That takes {cost} Tera Captain {'change' if cost == 1 else 'changes'} "
            f"and you have {left} left.",
        )
    return [CaptainChange(slot_id, d, a) for d, a in zip_longest(dropped, added)]
