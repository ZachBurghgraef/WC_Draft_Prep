"""The rules of a Schedule, with no clock, database or network: who plays whom, when a Match is
played, and the standings. `tests/league/` holds the planned tests for each."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from datetime import time as clock_time
from typing import Literal
from zoneinfo import ZoneInfo

from wcd_api.not_built import NotBuiltYet

FORFEIT_DIFFERENTIAL = 3
MATCH_WINDOW = timedelta(hours=5)  # either side of the agreed time
POSTPONEMENTS_BEFORE_FORCED_FORFEIT = 2  # an Admin may force one after more than this many


@dataclass(frozen=True)
class Pairing:
    slot_a_id: int
    slot_b_id: int


def round_robin(slot_ids: Sequence[int]) -> list[list[Pairing]]:
    """Weeks of Pairings where every Coach meets every other once. With an odd number of Coaches,
    one sits out each week. An Admin edits this; it isn't a Schedule until they save it."""
    # The circle method: the first stays put while everyone else moves one seat round each week.
    first, *others = [*slot_ids, *([None] if len(slot_ids) % 2 else [])] or [None]
    schedule = []
    for week in range(len(others)):
        seats = [first, *others[week:], *others[:week]]
        half = len(seats) // 2
        pairs = zip(seats[:half], reversed(seats[half:]), strict=True)
        schedule.append([Pairing(a, b) for a, b in pairs if a is not None and b is not None])
    return schedule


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
    rank: int
    wins: int
    losses: int
    differential: int


def standings(slot_ids: Sequence[int], results: Sequence[MatchResult]) -> list[Standing]:
    """One Pool's table: by wins, then Differential, then head to head. `results` may include
    Matches against another Pool, which count for the Coach who is in this one. Coaches who are
    still level share a rank, in the order they came in."""
    wins = dict.fromkeys(slot_ids, 0)
    losses = dict.fromkeys(slot_ids, 0)
    differential = dict.fromkeys(slot_ids, 0)
    for r in results:
        margin = r.margin if r.result in ("battle", "admin") else FORFEIT_DIFFERENTIAL
        for slot in {r.pairing.slot_a_id, r.pairing.slot_b_id} & wins.keys():
            won = slot == r.winner_slot_id
            (wins if won else losses)[slot] += 1
            differential[slot] += margin if won else -margin

    def record(slot: int) -> tuple[int, int]:
        return wins[slot], differential[slot]

    def head_to_head(slot: int) -> int:
        """Wins against the Coaches with the same record."""
        level = {s for s in slot_ids if record(s) == record(slot)}
        return sum(
            r.winner_slot_id == slot and {r.pairing.slot_a_id, r.pairing.slot_b_id} <= level
            for r in results
        )

    places = {slot: (*record(slot), head_to_head(slot)) for slot in slot_ids}
    return [
        Standing(
            slot_id=slot,
            rank=1 + sum(other > places[slot] for other in places.values()),
            wins=wins[slot],
            losses=losses[slot],
            differential=differential[slot],
        )
        for slot in sorted(slot_ids, key=lambda s: places[s], reverse=True)
    ]


def may_forfeit(postponements: int, *, has_time: bool, deadline_passed: bool) -> bool:
    """Whether an Admin may forfeit a Match nobody has decided: after more than two Postponements,
    or when the Coaches let the Weekly Deadline pass without a time."""
    return postponements > POSTPONEMENTS_BEFORE_FORCED_FORFEIT or (deadline_passed and not has_time)


def is_hidden(kind: str, starts_on: date, zone: str, now: datetime) -> bool:
    """A Rivalry Week's Matches are a secret until it begins."""
    return kind == "rivalry" and now.astimezone(ZoneInfo(zone)).date() < starts_on


def is_secret(kind: str, starts_on: date, zone: str, now: datetime, *, postponements: int) -> bool:
    """Whether Coaches may not know of a Match yet. One that was postponed into a hidden week isn't
    a secret: everyone saw it in the week it came from."""
    return postponements == 0 and is_hidden(kind, starts_on, zone, now)


def deadline(starts_on: date, day: int, time: str, zone: str) -> datetime:
    """A week's Weekly Deadline: the first `day` (0 is Monday) on or after the week starts."""
    on = starts_on + timedelta(days=(day - starts_on.weekday()) % 7)
    return datetime.combine(on, clock_time.fromisoformat(time), ZoneInfo(zone))
