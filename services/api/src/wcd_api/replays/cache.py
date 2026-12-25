"""Downloaded replays and ratings in one SQLite file, so analyses can run again without Showdown.

    with ReplayCache() as cache:
        for player in cache.players():
            battles = cache.battles(player)  # from that player's side, oldest first

A replay is kept exactly as Showdown sent it, once, however many cached players were in it.
"""

from __future__ import annotations

import json
import sqlite3
import zlib
from collections.abc import Callable, Sequence
from datetime import UTC, date, datetime, timedelta
from pathlib import Path
from types import TracebackType
from typing import Any, Self

from wcd_api.replays.history import PlayedBattle, seen_by
from wcd_api.replays.showdown import Replay, Showdown, format_id, is_draft
from wcd_api.replays.timeline import user_id

DATA = Path(__file__).resolve().parents[3] / "data" / "replays"
CACHE = DATA / "cache.sqlite3"
RATINGS_LAST = timedelta(days=30)  # replays never change, but ratings do

TABLES = """
CREATE TABLE IF NOT EXISTS replays (
    id TEXT PRIMARY KEY, format TEXT NOT NULL, uploaded INTEGER NOT NULL,
    p1 TEXT NOT NULL, p2 TEXT NOT NULL, raw BLOB NOT NULL
);
CREATE INDEX IF NOT EXISTS replays_p1 ON replays (p1);
CREATE INDEX IF NOT EXISTS replays_p2 ON replays (p2);
CREATE TABLE IF NOT EXISTS ladders (player TEXT PRIMARY KEY, day TEXT NOT NULL, raw TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS players (player TEXT PRIMARY KEY);
"""


class ReplayCache:
    def __init__(self, file: Path = CACHE) -> None:
        file.parent.mkdir(parents=True, exist_ok=True)
        # Each save stands on its own, so an interrupted run keeps what it has.
        self._db = sqlite3.connect(file, isolation_level=None)
        self._db.executescript(TABLES)

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        kind: type[BaseException] | None,
        error: BaseException | None,
        trace: TracebackType | None,
    ) -> None:
        self._db.close()

    def players(self) -> list[str]:
        """User ids of the players chosen for analysis, not everyone who appears in a replay."""
        return [p for (p,) in self._db.execute("SELECT player FROM players ORDER BY player")]

    def choose(self, players: Sequence[str]) -> None:
        self._db.executemany(
            "INSERT OR IGNORE INTO players VALUES (?)", [(user_id(p),) for p in players]
        )

    def battles(self, player: str, wanted: Callable[[str], bool] = is_draft) -> list[PlayedBattle]:
        """The player's saved battles in the wanted formats, oldest first. Leaves out unfinished
        ones."""
        name = user_id(player)
        rows = self._db.execute(
            "SELECT format, raw FROM replays WHERE ? IN (p1, p2) ORDER BY uploaded, id", (name,)
        )
        battles = []
        for its_format, raw in rows:
            if wanted(its_format):
                try:
                    battles.append(seen_by(name, _replay(raw)))
                except ValueError:
                    continue
        return battles

    def replay(self, replay_id: str, showdown: Showdown) -> Replay | None:
        """Downloaded only if it isn't saved. None if Showdown no longer has it."""
        saved = self._db.execute("SELECT raw FROM replays WHERE id = ?", (replay_id,)).fetchone()
        if saved:
            return _replay(saved[0])
        raw = showdown.download(replay_id)
        if raw is None:
            return None
        p1, p2 = (user_id(name) for name in raw["players"][:2])
        packed = zlib.compress(json.dumps(raw).encode())
        self._db.execute(
            "INSERT OR IGNORE INTO replays VALUES (?, ?, ?, ?, ?, ?)",
            (raw["id"], format_id(raw["id"]), raw["uploadtime"], p1, p2, packed),
        )
        return Replay.read(raw)

    def ladders(self, player: str, showdown: Showdown | None = None) -> dict[str, Any]:
        """The player's record on each ladder. With `showdown`, looks it up if there is none saved
        from the last 30 days; without, answers from the file alone."""
        name, today = user_id(player), datetime.now(UTC).date()
        saved = self._db.execute(
            "SELECT day, raw FROM ladders WHERE player = ?", (name,)
        ).fetchone()
        found: dict[str, Any]
        if showdown is None or (saved and today - date.fromisoformat(saved[0]) < RATINGS_LAST):
            found = json.loads(saved[1]) if saved else {}
            return found
        found = showdown.ladders(name)
        self._db.execute(
            "INSERT OR REPLACE INTO ladders VALUES (?, ?, ?)",
            (name, today.isoformat(), json.dumps(found)),
        )
        return found


def _replay(packed: bytes) -> Replay:
    return Replay.read(json.loads(zlib.decompress(packed)))
