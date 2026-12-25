"""A Season's Schedule and results in the database. Who may see a hidden week is decided here, so no
page can show one by mistake. The rules themselves are in `rules.py`; a Battle that decides a Match
is saved in `battles/store.py`."""

from __future__ import annotations

from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from datetime import date, datetime
from itertools import pairwise
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import Connection, Engine, Row, delete, func, insert, select, update

from wcd_api.access.store import Clock, utc_now
from wcd_api.battles.tables import battles
from wcd_api.schedule.rules import (
    FORFEIT_DIFFERENTIAL,
    MatchResult,
    Pairing,
    deadline,
    is_hidden,
)
from wcd_api.schedule.tables import availabilities, late_notices, matches, postponements, weeks
from wcd_api.season.store import Season


class ScheduleError(Exception):
    """A refused change. `code` is stable; the message is written for the person."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class PlannedMatch:
    pairing: Pairing
    match_id: int | None = None  # one that's on the Schedule already


@dataclass(frozen=True)
class PlannedWeek:
    kind: str
    starts_on: date
    matches: tuple[PlannedMatch, ...]


@dataclass(frozen=True)
class Result:
    result: str  # as in `tables.matches`
    winner_slot_id: int | None
    margin: int


@dataclass(frozen=True)
class Match:
    id: int
    slot_a_id: int
    slot_b_id: int
    plays_at: datetime | None
    postponements: int
    result: Result | None
    battle_id: int | None


@dataclass(frozen=True)
class Week:
    number: int
    kind: str
    starts_on: date
    deadline: datetime
    current: bool
    hidden: bool
    matches: tuple[Match, ...]


class ScheduleStore:
    def __init__(self, engine: Engine, *, clock: Clock = utc_now) -> None:
        self._engine = engine
        self._now = clock

    def weeks(self, season: Season, *, see_hidden: bool) -> list[Week]:
        """In order. A Rivalry Week that hasn't begun has no Matches unless `see_hidden`."""
        s = season.settings
        today = self._now().astimezone(ZoneInfo(s.deadline_zone)).date()
        of_season = matches.c.week_id.in_(select(weeks.c.id).where(weeks.c.season_id == season.id))
        with self._engine.connect() as db:
            found = db.execute(
                select(weeks).where(weeks.c.season_id == season.id).order_by(weeks.c.number)
            ).all()
            played = db.execute(select(matches).where(of_season).order_by(matches.c.id)).all()
            ids = select(matches.c.id).where(of_season)
            moved = _pairs(
                db.execute(
                    select(postponements.c.match_id, func.count())
                    .where(postponements.c.match_id.in_(ids))
                    .group_by(postponements.c.match_id)
                )
            )
            # A Forfeit entered after a Battle was played doesn't count it.
            battle = _pairs(
                db.execute(
                    select(battles.c.match_id, battles.c.id)
                    .join(matches, matches.c.id == battles.c.match_id)
                    .where(battles.c.match_id.in_(ids))
                    .where(matches.c.result.in_(("battle", "admin")))
                )
            )
        current = max((w.number for w in found if w.starts_on <= today), default=None)
        schedule = []
        for w in found:
            hidden = is_hidden(w.kind, w.starts_on, s.deadline_zone, self._now())
            schedule.append(
                Week(
                    number=w.number,
                    kind=w.kind,
                    starts_on=w.starts_on,
                    deadline=deadline(
                        w.starts_on, s.deadline_day, s.deadline_time, s.deadline_zone
                    ),
                    current=w.number == current,
                    hidden=hidden,
                    matches=tuple(
                        Match(
                            id=m.id,
                            slot_a_id=m.slot_a_id,
                            slot_b_id=m.slot_b_id,
                            plays_at=m.plays_at,
                            postponements=moved.get(m.id, 0),
                            result=_result(m),
                            battle_id=battle.get(m.id),
                        )
                        for m in played
                        if m.week_id == w.id and (see_hidden or not hidden)
                    ),
                )
            )
        return schedule

    def results(self, season_id: int) -> list[MatchResult]:
        """Every decided Match of the Season, for `rules.standings`."""
        with self._engine.connect() as db:
            rows = db.execute(
                select(matches)
                .join(weeks, weeks.c.id == matches.c.week_id)
                .where(weeks.c.season_id == season_id)
                .where(matches.c.result.is_not(None))
                .order_by(matches.c.id)
            ).all()
        return [
            MatchResult(Pairing(m.slot_a_id, m.slot_b_id), r.result, r.winner_slot_id, r.margin)  # type: ignore[arg-type]  # the table's own values
            for m in rows
            if (r := _result(m))
        ]

    # --- For Admins -----------------------------------------------------------------------------

    def save(self, season: Season, planned: Sequence[PlannedWeek]) -> None:
        """Make this the Season's Schedule, the first week being week 1. Matches named by id keep
        their time and result, whichever week they're in now. All or nothing."""
        _check_weeks(planned)
        of_season = weeks.c.season_id == season.id
        in_a_pool = {s.slot_id for pool in season.pools for s in pool.order}
        with self._engine.begin() as db:
            # Writing first holds the database, so no Battle can decide a Match halfway through.
            db.execute(update(weeks).where(of_season).values(season_id=weeks.c.season_id))
            week_ids = _pairs(db.execute(select(weeks.c.number, weeks.c.id).where(of_season)))
            before = {
                m.id: m
                for m in db.execute(
                    select(matches).where(matches.c.week_id.in_(week_ids.values()))
                ).all()
            }
            kept: set[int] = set()
            for number, week in enumerate(planned, start=1):
                about = {"kind": week.kind, "starts_on": week.starts_on}
                if number in week_ids:
                    db.execute(update(weeks).where(weeks.c.id == week_ids[number]).values(**about))
                else:
                    key = db.execute(
                        insert(weeks).values(season_id=season.id, number=number, **about)
                    ).inserted_primary_key
                    assert key is not None
                    week_ids[number] = key[0]
                for planned_match in week.matches:
                    a, b = planned_match.pairing.slot_a_id, planned_match.pairing.slot_b_id
                    old = None
                    if planned_match.match_id is not None:
                        old = before.get(planned_match.match_id)
                        if old is None or old.id in kept:
                            raise ScheduleError(
                                "schedule-changed",
                                "The schedule has changed since you opened it. Reload the page.",
                            )
                    if old is not None and {old.slot_a_id, old.slot_b_id} == {a, b}:
                        kept.add(old.id)
                        db.execute(
                            update(matches)
                            .where(matches.c.id == old.id)
                            .values(week_id=week_ids[number])
                        )
                        continue
                    if not {a, b} <= in_a_pool:
                        raise ScheduleError(
                            "not-in-a-pool", "Only coaches in one of the season's pools can play."
                        )
                    db.execute(
                        insert(matches).values(week_id=week_ids[number], slot_a_id=a, slot_b_id=b)
                    )
            gone = before.keys() - kept
            if any(before[m].result is not None for m in gone):
                raise ScheduleError(
                    "already-decided",
                    "A match that has a result can't be removed. Clear its result first.",
                )
            _delete_matches(db, gone)
            _delete_weeks(db, [id_ for n, id_ in week_ids.items() if n > len(planned)])

    def set_result(
        self,
        season: Season,
        match_id: int,
        result: str,
        winner_slot_id: int | None,
        margin: int | None,
    ) -> None:
        """Enter a Forfeit, or a result by hand. A Battle saved for the Match stays with it: its
        stats count unless the Match was forfeited."""
        with self._engine.begin() as db:
            pair = self._decidable(db, season, match_id)
            if (winner_slot_id is None) != (result == "double-forfeit"):
                raise ScheduleError("wrong-winner", "Say who won, unless both forfeited.")
            if winner_slot_id is not None and winner_slot_id not in pair:
                raise ScheduleError("wrong-winner", "The winner has to be one of the two coaches.")
            if result == "admin" and margin is None:
                raise ScheduleError("no-margin", "Say how many Pokémon the winner had left.")
            db.execute(
                update(matches)
                .where(matches.c.id == match_id)
                .values(
                    result=result,
                    winner_slot_id=winner_slot_id,
                    margin=margin if result == "admin" else None,
                    decided_at=self._now(),
                )
            )

    def clear_result(self, season: Season, match_id: int) -> None:
        """The Match is still to be played. A Battle that decided it is kept, but for no Match."""
        with self._engine.begin() as db:
            self._decidable(db, season, match_id)
            db.execute(update(battles).where(battles.c.match_id == match_id).values(match_id=None))
            db.execute(
                update(matches)
                .where(matches.c.id == match_id)
                .values(result=None, winner_slot_id=None, margin=None, decided_at=None)
            )

    def _decidable(self, db: Connection, season: Season, match_id: int) -> tuple[int, int]:
        """The two Coaches of a Match whose week isn't hidden."""
        m = db.execute(
            select(matches, weeks.c.kind, weeks.c.starts_on)
            .join(weeks, weeks.c.id == matches.c.week_id)
            .where(matches.c.id == match_id)
            .where(weeks.c.season_id == season.id)
        ).first()
        if m is None:
            raise ScheduleError("unknown-match", "No such match.")
        if is_hidden(m.kind, m.starts_on, season.settings.deadline_zone, self._now()):
            # The standings would give it away.
            raise ScheduleError("hidden-match", "That match is hidden until its week starts.")
        return m.slot_a_id, m.slot_b_id


def _check_weeks(planned: Sequence[PlannedWeek]) -> None:
    for before, after in pairwise(planned):
        if after.starts_on <= before.starts_on:
            raise ScheduleError("weeks-out-of-order", "Each week has to start after the last one.")
        if before.kind == "catch-up":
            raise ScheduleError("catch-up-not-last", "The catch-up week has to be the last one.")
    for m in (m for week in planned for m in week.matches):
        if m.pairing.slot_a_id == m.pairing.slot_b_id:
            raise ScheduleError("same-coach", "A coach can't play themselves.")


def _delete_matches(db: Connection, ids: Iterable[int]) -> None:
    ids = list(ids)
    for table in (postponements, late_notices):
        db.execute(delete(table).where(table.c.match_id.in_(ids)))
    db.execute(delete(matches).where(matches.c.id.in_(ids)))


def _delete_weeks(db: Connection, ids: Iterable[int]) -> None:
    ids = list(ids)
    if db.execute(select(postponements.c.id).where(postponements.c.from_week_id.in_(ids))).first():
        raise ScheduleError("week-in-use", "A match was postponed from a week you removed.")
    db.execute(delete(availabilities).where(availabilities.c.week_id.in_(ids)))
    db.execute(delete(weeks).where(weeks.c.id.in_(ids)))


def _pairs(rows: Iterable[Row[int, int]]) -> dict[int, int]:
    return {row[0]: row[1] for row in rows}


def _result(match: Row[Any]) -> Result | None:
    if match.result is None:
        return None
    margin = FORFEIT_DIFFERENTIAL if match.margin is None else match.margin
    return Result(match.result, match.winner_slot_id, margin)
