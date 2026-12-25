"""Reading a Season's Schedule and results from the database. Who may see a hidden week is decided
here, so no page can show one by mistake. The rules themselves are in `rules.py`."""

from __future__ import annotations

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, datetime
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import Engine, Row, func, select

from wcd_api.access.store import Clock, utc_now
from wcd_api.battles.tables import battles
from wcd_api.schedule.rules import (
    FORFEIT_DIFFERENTIAL,
    MatchResult,
    Pairing,
    deadline,
    is_hidden,
)
from wcd_api.schedule.tables import matches, postponements, weeks
from wcd_api.season.store import Season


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
            moved = _by_match(
                db.execute(
                    select(postponements.c.match_id, func.count())
                    .where(postponements.c.match_id.in_(ids))
                    .group_by(postponements.c.match_id)
                )
            )
            # A Forfeit entered after a Battle was played doesn't count it.
            battle = _by_match(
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


def _by_match(rows: Iterable[Row[int, int]]) -> dict[int, int]:
    return {row[0]: row[1] for row in rows}


def _result(match: Row[Any]) -> Result | None:
    if match.result is None:
        return None
    margin = FORFEIT_DIFFERENTIAL if match.margin is None else match.margin
    return Result(match.result, match.winner_slot_id, margin)
