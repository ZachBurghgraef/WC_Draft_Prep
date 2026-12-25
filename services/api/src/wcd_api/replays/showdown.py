"""Downloads a player's public replays and ratings from the main Showdown site.

Its API is described in https://github.com/smogon/pokemon-showdown-client/blob/master/WEB-API.md.
Only replays someone chose to upload are there.
"""

from __future__ import annotations

import json
import time
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from pathlib import Path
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
        ids: dict[str, None] = {}  # pages can overlap, so each id once, in order
        search = {"user": user_id(player)}
        while True:
            found = self._get(f"{REPLAYS}/search.json", search)
            for replay in found:
                if wanted(format_id(replay["id"])) and since <= _day(replay["uploadtime"]) <= until:
                    ids[replay["id"]] = None
            if len(found) <= PAGE or _day(found[-1]["uploadtime"]) < since:
                return list(reversed(ids))
            search["before"] = str(found[-1]["uploadtime"])

    def replay(self, replay_id: str, saved_in: Path) -> Replay:
        """Downloads it once: a replay never changes, so later runs read the saved file."""
        file = saved_in / f"{replay_id}.json"
        if file.exists():
            found = json.loads(file.read_text(encoding="utf-8"))
        else:
            found = self._get(f"{REPLAYS}/{replay_id}.json")
            saved_in.mkdir(parents=True, exist_ok=True)
            file.write_text(json.dumps(found), encoding="utf-8")
        return Replay(found["id"], found["format"], _day(found["uploadtime"]), found["log"])

    def best_rating(self, player: str) -> int | None:
        """Their highest Elo today on any ladder they've played enough. Draft has no rating."""
        try:
            ratings = self._get(f"{USERS}/{user_id(player)}.json").get("ratings")
        except httpx.HTTPStatusError as err:
            if err.response.status_code == 404:
                return None
            raise
        # An account with no ratings has an empty list here instead of an object.
        ladders = ratings.values() if isinstance(ratings, dict) else []
        return max(
            (round(r["elo"]) for r in ladders if int(r["w"]) + int(r["l"]) >= FEWEST_GAMES),
            default=None,
        )


def _day(timestamp: int) -> date:
    return datetime.fromtimestamp(timestamp, UTC).date()
