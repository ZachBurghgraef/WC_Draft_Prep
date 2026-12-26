"""Who turned up for a Match: the Coaches who used the Battle Server in its Match Window. Nothing is
kept about a login that isn't for a Match."""

from __future__ import annotations

from collections.abc import Collection
from datetime import datetime

from sqlalchemy import Connection, insert, or_, select

from wcd_api.schedule.rules import MATCH_WINDOW
from wcd_api.schedule.tables import arrivals, matches


def note_arrival(db: Connection, slot_ids: Collection[int], now: datetime) -> None:
    """These Coach Slots' Coach is on the Battle Server now."""
    due = db.execute(
        select(matches.c.id, matches.c.slot_a_id, matches.c.slot_b_id)
        .where(or_(matches.c.slot_a_id.in_(slot_ids), matches.c.slot_b_id.in_(slot_ids)))
        .where(matches.c.result.is_(None))
        .where(matches.c.plays_at.between(now - MATCH_WINDOW, now + MATCH_WINDOW))
    ).all()
    for m in due:
        for slot in {m.slot_a_id, m.slot_b_id} & set(slot_ids):
            this = (arrivals.c.match_id == m.id) & (arrivals.c.slot_id == slot)
            if db.execute(select(arrivals).where(this)).first() is None:
                db.execute(insert(arrivals).values(match_id=m.id, slot_id=slot, at=now))
