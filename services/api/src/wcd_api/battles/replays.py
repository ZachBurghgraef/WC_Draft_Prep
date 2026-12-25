"""Fetches one replay from the main Showdown site, for a Match played there."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime

import httpx

from wcd_api.replays.showdown import REPLAYS


class ReplayError(Exception):
    """`code` is stable; the message is written for the person."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class PublicReplay:
    id: str
    format_id: str
    uploaded_at: datetime
    log: str


class ReplaySite:
    def __init__(self, http: httpx.Client | None = None) -> None:
        self._http = http or httpx.Client(timeout=15)

    def fetch(self, replay_id: str) -> PublicReplay:
        try:
            answer = self._http.get(f"{REPLAYS}/{replay_id}.json")
            if answer.status_code == 404:
                raise ReplayError("unknown-replay", "Showdown doesn't have that replay.")
            answer.raise_for_status()
            found = answer.json()
            return PublicReplay(
                id=found["id"],
                format_id=found["formatid"],
                uploaded_at=datetime.fromtimestamp(found["uploadtime"], UTC),
                log=found["log"],
            )
        except (httpx.HTTPError, ValueError, KeyError):
            raise ReplayError(
                "showdown-unavailable", "Showdown didn't answer. Try again in a minute."
            ) from None
