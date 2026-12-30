"""Deciding a Match: finding it, keeping a Rivalry Week secret, and recording or clearing its
result.

The only code that writes a result. A Battle, a replay, an Admin and a missed Weekly Deadline all
come through here, inside their own transaction, so whatever else they save lands with the result
or not at all.
"""

from __future__ import annotations

from collections.abc import Collection
from datetime import datetime
from typing import Any, Literal

from sqlalchemy import Connection, Row, Select, func, select, update

from wcd_api.refusals import Refused
from wcd_api.schedule.rules import is_secret
from wcd_api.schedule.tables import match_passes, matches, postponements, weeks
from wcd_api.season.store import Season

ResultKind = Literal["battle", "forfeit", "double-forfeit", "admin"]


class ScheduleError(Refused):
    """A refused change to the Schedule or a Match."""


# --- Finding a Match ----------------------------------------------------------------------------


def newest_pass(db: Connection, slot_ids: Collection[int]) -> Row[Any] | None:
    """The Match one of these Coach Slots said they're about to play, if it still has no result."""
    held: Select[Any] = (
        select(match_passes.c.slot_id, match_passes.c.match_id, weeks.c.season_id, weeks.c.number)
        .join(matches, matches.c.id == match_passes.c.match_id)
        .join(weeks, weeks.c.id == matches.c.week_id)
        .where(match_passes.c.slot_id.in_(slot_ids))
        .where(matches.c.result.is_(None))
        .order_by(match_passes.c.at.desc())
    )
    return db.execute(held).first()


def look_up(
    db: Connection, season: Season, match_id: int, now: datetime, *, as_admin: bool
) -> Row[Any]:
    """A Match of this Season that isn't a secret, with its week. Coaches are told that a secret
    one doesn't exist."""
    m = db.execute(
        _with_week().where(matches.c.id == match_id).where(weeks.c.season_id == season.id)
    ).first()
    secret = m is not None and _secret(m, season, now)
    if m is None or (secret and not as_admin):
        raise ScheduleError("unknown-match", "No such match.")
    if secret:
        # The standings would give it away.
        raise ScheduleError("hidden-match", "That match is hidden until its week starts.")
    return m


def hold(
    db: Connection, season: Season, match_id: int, now: datetime, *, as_admin: bool
) -> Row[Any]:
    """The same, and nobody else can change it until this transaction ends."""
    lock(db, season)
    return look_up(db, season, match_id, now, as_admin=as_admin)


def lock(db: Connection, season: Season) -> None:
    """Take the Season's Schedule until this transaction ends. Writing does that in SQLite, which
    then holds the whole database, and in Postgres, which holds these rows."""
    db.execute(
        update(weeks).where(weeks.c.season_id == season.id).values(season_id=weeks.c.season_id)
    )


def refuse_decided(match: Row[Any]) -> None:
    if match.result is not None:
        raise _decided()


def _with_week() -> Select[Any]:
    postponed = (
        select(func.count())
        .where(postponements.c.match_id == matches.c.id)
        .correlate(matches)
        .scalar_subquery()
        .label("postponed")
    )
    return select(matches, weeks.c.number, weeks.c.kind, weeks.c.starts_on, postponed).join(
        weeks, weeks.c.id == matches.c.week_id
    )


def _secret(match: Row[Any], season: Season, now: datetime) -> bool:
    zone = season.settings.deadline_zone
    return is_secret(match.kind, match.starts_on, zone, now, postponements=match.postponed)


# --- Its result ---------------------------------------------------------------------------------


def record_result(
    db: Connection,
    match_id: int,
    result: ResultKind,
    winner_slot_id: int | None,
    margin: int | None,
    now: datetime,
    *,
    replace: bool = False,
) -> None:
    """Decide the Match. `margin` is for one that was played; a Forfeit has none. Only `replace`
    changes a result that's already there."""
    this = update(matches).where(matches.c.id == match_id)
    if not replace:
        this = this.where(matches.c.result.is_(None))
    done = db.execute(
        this.values(result=result, winner_slot_id=winner_slot_id, margin=margin, decided_at=now)
    )
    if done.rowcount != 1:
        raise _decided()


def clear_result(db: Connection, match_id: int) -> None:
    """The Match is still to be played."""
    db.execute(
        update(matches)
        .where(matches.c.id == match_id)
        .values(result=None, winner_slot_id=None, margin=None, decided_at=None)
    )


def _decided() -> ScheduleError:
    return ScheduleError("already-decided", "That match already has a result.")
