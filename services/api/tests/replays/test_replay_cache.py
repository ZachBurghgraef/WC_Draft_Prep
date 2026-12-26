"""Seam: collect many players' replays from a stand-in for Showdown's site, then read them back
from the cache alone."""

from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path

import httpx
import pytest

from wcd_api.replays.cache import ReplayCache
from wcd_api.replays.collect import main, semi_regulars
from wcd_api.replays.showdown import Listed, Showdown, best_rating

NOW = datetime.now(UTC)


def battle_log(p1: str, p2: str) -> str:
    """p1 wins."""
    return "\n".join(
        [
            f"|player|p1|{p1}|1|",
            f"|player|p2|{p2}|2|",
            "|switch|p1a: Mew|Mew|100/100",
            "|switch|p2a: Mew|Mew|100/100",
            "|turn|1",
            "|faint|p2a: Mew",
            f"|win|{p1}",
        ]
    )


class FakeSite:
    def __init__(self) -> None:
        self.replays: list[dict[str, object]] = []  # newest first
        self.gone: set[str] = set()
        self.down = False
        self.requests: list[str] = []

    def add(self, p1: str, p2: str, weeks_ago: int, format_id: str = "gen9draft") -> str:
        replay = {
            "id": f"{format_id}-{len(self.replays)}",
            "format": format_id,
            "players": [p1, p2],
            "uploadtime": int((NOW - timedelta(weeks=weeks_ago)).timestamp()),
            "log": battle_log(p1, p2),
        }
        self.replays.append(replay)
        self.replays.sort(key=lambda r: -int(str(r["uploadtime"])))
        return str(replay["id"])

    def add_regular(self, player: str) -> None:
        for week in range(12):
            self.add(player, f"Rival {week % 6}", week)

    def answer(self, request: httpx.Request) -> httpx.Response:
        path, asked = request.url.path, request.url.params
        self.requests.append(path)
        if self.down:
            return httpx.Response(503)
        if path == "/search.json":
            return httpx.Response(200, json=[r for r in self.replays if _matches(r, asked)])
        if path.startswith("/users/"):
            return httpx.Response(200, json={"ratings": {"gen9ou": {"elo": 1500, "w": 20, "l": 9}}})
        found = [r for r in self.replays if path == f"/{r['id']}.json" and r["id"] not in self.gone]
        return httpx.Response(200, json=found[0]) if found else httpx.Response(404)

    def client(self) -> Showdown:
        return Showdown(httpx.Client(transport=httpx.MockTransport(self.answer)), pause=0)


def _matches(replay: dict[str, object], asked: httpx.QueryParams) -> bool:
    if "format" in asked:
        return replay["format"] == asked["format"]
    players = replay["players"]
    assert isinstance(players, list)
    return asked["user"] in [p.lower().replace(" ", "") for p in players]


@pytest.fixture
def site() -> FakeSite:
    return FakeSite()


@pytest.fixture
def file(tmp_path: Path) -> Path:
    return tmp_path / "cache.sqlite3"


@pytest.fixture
def collect(site: FakeSite, file: Path) -> Callable[..., int]:
    return lambda *args: main(["--cache", str(file), *args], site.client())


def test_reads_battles_and_ratings_back_without_showdown(
    site: FakeSite, collect: Callable[..., int], file: Path
) -> None:
    site.add_regular("Red")
    site.add("Rival 1", "Red", 40, "gen9natdexdraft")  # older, and another draft format
    site.add("Red", "Rival 1", 2, "gen9ou")
    assert collect() == 0
    with ReplayCache(file) as cache:
        assert cache.players() == ["red"]
        battles = cache.battles("Red")
        assert [b.result for b in battles] == ["L"] + ["W"] * 12  # oldest first
        assert len(cache.battles("Red", lambda f: f == "gen9draft")) == 12
        assert best_rating(cache.ladders("Rival 1")) == 1500
        assert cache.ladders("Never seen") == {}


def test_a_second_run_downloads_only_new_replays(
    site: FakeSite, collect: Callable[..., int]
) -> None:
    site.add_regular("Red")
    collect("--players", "1")
    site.requests.clear()
    new = site.add("Red", "Rival 1", 0)
    collect("--players", "1")
    assert site.requests == ["/search.json", f"/{new}.json"]


def test_a_replay_between_two_chosen_players_is_downloaded_once(
    site: FakeSite, collect: Callable[..., int], file: Path
) -> None:
    site.add_regular("Red")
    site.add_regular("Blue")
    shared = site.add("Red", "Blue", 1)
    collect()
    assert site.requests.count(f"/{shared}.json") == 1
    with ReplayCache(file) as cache:
        assert cache.battles("Red")[-2].id == cache.battles("Blue")[-2].id == shared


def test_asking_for_more_players_keeps_the_ones_it_has(
    site: FakeSite, collect: Callable[..., int], file: Path
) -> None:
    for player in ("Red", "Blue", "Green"):
        site.add_regular(player)
    collect("--players", "1")
    with ReplayCache(file) as cache:
        first = cache.players()
    collect("--players", "3")
    with ReplayCache(file) as cache:
        assert len(first) == 1
        assert set(first) < set(cache.players()) == {"red", "blue", "green"}


def test_carries_on_after_showdown_goes_down(
    site: FakeSite, collect: Callable[..., int], capsys: pytest.CaptureFixture[str]
) -> None:
    site.add_regular("Red")
    site.down = True
    assert collect() == 1
    assert "Run it again to carry on." in capsys.readouterr().err
    site.down = False
    assert collect() == 0


def test_leaves_out_a_replay_taken_down_since_the_search(
    site: FakeSite, collect: Callable[..., int], file: Path
) -> None:
    site.add_regular("Red")
    site.gone.add("gen9draft-3")
    assert collect() == 0
    with ReplayCache(file) as cache:
        assert len(cache.battles("Red")) == 11


def listed(games: int, weeks: int, opponents: int) -> list[Listed]:
    return [
        Listed(
            f"gen9draft-{n}",
            (NOW - timedelta(weeks=n % weeks)).date(),
            ("red", f"rival{n % opponents}"),
        )
        for n in range(games)
    ]


@pytest.mark.parametrize(
    ("games", "weeks", "opponents", "counts"),
    [
        (10, 8, 5, True),
        (30, 10, 10, True),
        (9, 9, 5, False),  # too few games
        (31, 10, 10, False),  # plays far more than most
        (20, 7, 10, False),  # all in a short burst
        (20, 10, 4, False),  # always the same few people
    ],
)
def test_who_counts_as_semi_regular(games: int, weeks: int, opponents: int, counts: bool) -> None:
    assert ("red" in semi_regulars(listed(games, weeks, opponents))) == counts
