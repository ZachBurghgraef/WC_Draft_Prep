"""What each Pokémon did in a practice Battle, for the site to show once. Nothing is saved (Zach,
2026-12-27): the stats wait in this process's memory until the Coach's page picks them up, or for
half an hour, and a restart drops them."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from datetime import datetime, timedelta
from threading import Lock

from sqlalchemy import Engine, select

from wcd_api.access.store import Clock, coaches, showdown_id, utc_now
from wcd_api.battles.parse import ParsedBattle, read_battle
from wcd_api.replays.timeline import Side

WAITS_FOR = timedelta(minutes=30)


@dataclass(frozen=True)
class PracticeResult:
    names: dict[Side, str]  # the Coaches'
    you: Side
    battle: ParsedBattle


class PracticeResults:
    def __init__(self, engine: Engine, *, clock: Clock = utc_now) -> None:
        self._engine = engine
        self._now = clock
        self._lock = Lock()
        self._waiting: dict[int, tuple[PracticeResult, datetime]] = {}  # by Coach

    def add(self, players: Mapping[Side, str], log: str) -> None:
        """Keep a finished Battle's stats for its two Coaches, in place of any older ones.
        Raises ValueError if the log isn't a battle between two players."""
        battle = read_battle(log)
        ids = {side: showdown_id(name) for side, name in players.items()}
        with self._engine.connect() as db:
            rows = db.execute(
                select(coaches.c.id, coaches.c.display_name, coaches.c.showdown_userid).where(
                    coaches.c.showdown_userid.in_(ids.values())
                )
            ).all()
        known = {r.showdown_userid: r for r in rows}
        names = {s: known[i].display_name if i in known else players[s] for s, i in ids.items()}
        until = self._now() + WAITS_FOR
        with self._lock:
            self._forget_old()
            for side, id_ in ids.items():
                if id_ in known:
                    self._waiting[known[id_].id] = PracticeResult(names, side, battle), until

    def take(self, coach_id: int) -> PracticeResult | None:
        """The Coach's newest, which is forgotten here at the same time."""
        with self._lock:
            self._forget_old()
            result, _ = self._waiting.pop(coach_id, (None, None))
        return result

    def _forget_old(self) -> None:
        now = self._now()
        self._waiting = {c: kept for c, kept in self._waiting.items() if kept[1] > now}
