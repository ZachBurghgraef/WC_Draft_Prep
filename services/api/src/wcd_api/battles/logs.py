"""Where a Battle's logs are kept. The Full Log and input log hold both Coaches' real Sets, so
nothing may hand them out before the Match ends."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Protocol


@dataclass(frozen=True)
class SavedLogs:
    """Players appear as p1 and p2: Showdown usernames and chat are taken out before saving
    (ADR 0013), and the site fills in names from the Coach Slots."""

    spectator_view: str
    full_log: str | None  # an imported replay only has the Spectator View
    input_log: str | None


class BattleLogs(Protocol):
    """Files on the server, beside the database. They have to be added to the backups (ADR 0014),
    which only cover the database so far, before the first Battle is saved."""

    def save(self, battle_id: int, logs: SavedLogs) -> None: ...

    def load(self, battle_id: int) -> SavedLogs | None: ...

    def delete(self, battle_id: int) -> None: ...
