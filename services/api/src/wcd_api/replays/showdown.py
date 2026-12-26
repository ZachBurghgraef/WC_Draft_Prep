"""Finds and downloads public replays and ratings from the main Showdown site.

Its API is described in https://github.com/smogon/pokemon-showdown-client/blob/master/WEB-API.md.
Only replays someone chose to upload are there.
"""

from __future__ import annotations

import time
from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

import httpx

from wcd_api.replays.timeline import user_id

REPLAYS = "https://replay.pokemonshowdown.com"
USERS = "https://pokemonshowdown.com/users"
PAGE = 50  # a search returns one more than this when there is another page
FEWEST_GAMES = 20  # a ladder rating from fewer says little


@dataclass(frozen=True)
class Replay:
    id: str
    format: str  # as Showdown shows it, such as "[Gen 9] Draft"
    played: date
    log: str

    @classmethod
    def read(cls, raw: dict[str, Any]) -> Replay:
        return cls(raw["id"], raw["format"], _day(raw["uploadtime"]), raw["log"])


@dataclass(frozen=True)
class Listed:
    """A replay as a search shows it, before it's downloaded."""

    id: str
    played: date
    players: tuple[str, ...]  # user ids


def format_id(replay_id: str) -> str:
    """ "gen9draft-123" and "smogtours-gen9draft-123" are both gen9draft."""
    return replay_id.split("-")[-2]


def is_draft(format_id: str) -> bool:
    return "draft" in format_id


class Showdown:
    def __init__(self, http: httpx.Client | None = None, pause: float = 0.2) -> None:
        self._http = http or httpx.Client(timeout=30)
        self._pause = pause  # between requests, to go easy on a free service

    def _get(self, url: str, params: dict[str, str] | None = None) -> Any:
        time.sleep(self._pause)
        answer = self._http.get(url, params=params)
        answer.raise_for_status()
        return answer.json()

    def find(
        self,
        player: str,
        wanted: Callable[[str], bool] = is_draft,
        since: date = date.min,
        until: date = date.max,
    ) -> list[str]:
        """Ids of the player's public replays in the wanted formats, oldest first."""
        found = self._search({"user": user_id(player)}, since, until)
        ids = dict.fromkeys(r.id for r in found if wanted(format_id(r.id)))  # pages can overlap
        return list(reversed(ids))

    def played_in(self, format_id: str, since: date, until: date = date.max) -> list[Listed]:
        """Everyone's public replays in one format, newest first."""
        found = self._search({"format": format_id}, since, until)
        return list({r.id: r for r in found}.values())

    def _search(self, search: dict[str, str], since: date, until: date) -> Iterator[Listed]:
        while True:
            page = self._get(f"{REPLAYS}/search.json", search)
            for r in page:
                if since <= _day(r["uploadtime"]) <= until:
                    players = tuple(user_id(name) for name in r["players"])
                    yield Listed(r["id"], _day(r["uploadtime"]), players)
            if len(page) <= PAGE or _day(page[-1]["uploadtime"]) < since:
                return
            search = {**search, "before": str(page[-1]["uploadtime"])}

    def download(self, replay_id: str) -> dict[str, Any] | None:
        """As Showdown sends it, or None if it has been taken down since the search."""
        return self._get_if_there(f"{REPLAYS}/{replay_id}.json")

    def ladders(self, player: str) -> dict[str, Any]:
        """Their record on each ladder today, by format id. Draft has no ladder rating."""
        account = self._get_if_there(f"{USERS}/{user_id(player)}.json") or {}
        ratings = account.get("ratings")
        # An account with no ratings has an empty list here instead of an object.
        return ratings if isinstance(ratings, dict) else {}

    def _get_if_there(self, url: str) -> dict[str, Any] | None:
        try:
            answer: dict[str, Any] = self._get(url)
        except httpx.HTTPStatusError as err:
            if err.response.status_code == 404:
                return None
            raise
        return answer


def best_rating(ladders: dict[str, Any]) -> int | None:
    """The highest Elo on any ladder they've played enough."""
    return max(
        (round(r["elo"]) for r in ladders.values() if int(r["w"]) + int(r["l"]) >= FEWEST_GAMES),
        default=None,
    )


def _day(timestamp: int) -> date:
    return datetime.fromtimestamp(timestamp, UTC).date()
