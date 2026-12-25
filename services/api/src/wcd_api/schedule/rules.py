"""The rules of a Schedule, with no clock, database or network: who plays whom, when a Match is
played, and the standings. `tests/league/` holds the planned tests for each."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from wcd_api.not_built import NotBuiltYet

FORFEIT_DIFFERENTIAL = 3
POSTPONEMENTS_BEFORE_FORCED_FORFEIT = 2  # an Admin may force one after more than this many


@dataclass(frozen=True)
class Pairing:
    slot_a_id: int
    slot_b_id: int


def round_robin(slot_ids: Sequence[int]) -> list[list[Pairing]]:
    """Weeks of Pairings where every Coach meets every other once. With an odd number of Coaches,
    one sits out each week. An Admin edits this; it isn't a Schedule until they save it."""
    raise NotBuiltYet("Round robin", "M4")


@dataclass(frozen=True)
class TimeRange:
    start: datetime
    end: datetime


@dataclass(frozen=True)
class PlayAt:
    at: datetime


@dataclass(frozen=True)
class Postpone:
    """No time suits both Coaches, so the Match moves to the next week."""


@dataclass(frozen=True)
class Forfeited:
    slot_ids: tuple[int, ...]  # both of them in a Double Forfeit


def settle_time(
    pairing: Pairing, times_a: Sequence[TimeRange] | None, times_b: Sequence[TimeRange] | None
) -> PlayAt | Postpone | Forfeited:
    """What happens to a Match at the Weekly Deadline. None means that Coach never entered
    Availability, which is a Forfeit; an empty list means they entered it and are never free."""
    raise NotBuiltYet("Match times", "M4")


@dataclass(frozen=True)
class MatchResult:
    pairing: Pairing
    result: Literal["battle", "forfeit", "double-forfeit", "admin"]
    winner_slot_id: int | None
    margin: int


@dataclass(frozen=True)
class Standing:
    slot_id: int
    wins: int
    losses: int
    differential: int


def standings(slot_ids: Sequence[int], results: Sequence[MatchResult]) -> list[Standing]:
    """One Pool's table: by wins, then Differential, then head to head. `results` may include
    Matches against another Pool, which count for the Coach who is in this one."""
    raise NotBuiltYet("Standings", "M4")
