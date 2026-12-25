"""Seam: a username in, their graphs and summary out, against a stand-in for Showdown's site."""

from collections.abc import Callable
from datetime import date
from pathlib import Path

import httpx
import pytest

from wcd_api.replays.__main__ import main
from wcd_api.replays.showdown import PAGE, Showdown, best_rating

DAY = 86_400
START = 1_785_000_000  # 2026-07-25


def battle_log(winner: str, *, turns: int = 6, forfeit: bool = False, finished: bool = True) -> str:
    """Red falls behind, then the winner takes the last knockout."""
    loser = "p2a: Mew" if winner == "$Red_" else "p1a: Mew"
    return "\n".join(
        [
            "|player|p1|$Red_|1|",
            "|player|p2|Blue|2|",
            "|teamsize|p1|1",
            "|teamsize|p2|1",
            "|poke|p1|Mew|",
            "|poke|p2|Mew|",
            "|switch|p1a: Mew|Mew|100/100",
            "|switch|p2a: Mew|Mew|100/100",
            *(f"|turn|{n}\n|-damage|p1a: Mew|{100 - n}/100" for n in range(1, turns + 1)),
            *(["|-message|Someone forfeited."] if forfeit else [f"|faint|{loser}"]),
            *([f"|win|{winner}"] if finished else []),
        ]
    )


class FakeSite:
    def __init__(self) -> None:
        self.replays: list[dict[str, object]] = []  # newest first, as the search answers
        self.requests: list[str] = []

    def add(self, log: str, format_id: str = "gen9draft") -> str:
        n = len(self.replays)
        replay_id = f"{format_id}-{n}"
        self.replays.insert(
            0,
            {
                "id": replay_id,
                "format": "[Gen 9] Draft",
                "players": ["$Red_", "Blue"],
                "uploadtime": START + n * DAY,
                "log": log,
            },
        )
        return replay_id

    def answer(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request.url.path)
        if request.url.path == "/search.json":
            assert request.url.params["user"] == "red"
            before = int(request.url.params.get("before", 10**12))
            older = [r for r in self.replays if int(str(r["uploadtime"])) < before]
            return httpx.Response(200, json=older[: PAGE + 1])
        if request.url.path == "/users/blue.json":
            ladders = {
                "gen9ou": {"elo": 1512.4, "w": 15, "l": 9},
                "gen9uu": {"elo": 1900, "w": 1, "l": 0},
            }
            return httpx.Response(200, json={"ratings": ladders})
        found = [r for r in self.replays if request.url.path == f"/{r['id']}.json"]
        return httpx.Response(200, json=found[0]) if found else httpx.Response(404)

    def client(self) -> Showdown:
        return Showdown(httpx.Client(transport=httpx.MockTransport(self.answer)), pause=0)


@pytest.fixture
def site() -> FakeSite:
    return FakeSite()


@pytest.fixture
def run(site: FakeSite, tmp_path: Path) -> Callable[..., int]:
    return lambda *args: main(
        ["$Red_", "--out", str(tmp_path), "--cache", str(tmp_path / "cache.sqlite3"), *args],
        site.client(),
    )


def test_draws_all_six_graphs(site: FakeSite, run: Callable[..., int], tmp_path: Path) -> None:
    site.add(battle_log("$Red_"))
    site.add(battle_log("Blue", turns=9))
    assert run() == 0
    assert {p.name for p in tmp_path.glob("*.png")} == {
        "01-season-overview.png",
        "02-every-match.png",
        "03-match-comeback.png",
        "03-match-longest.png",
        "03-match-closest-loss.png",
        "04-lead-by-turn.png",
    }
    summary = (tmp_path / "summary.md").read_text(encoding="utf-8")
    assert "2 public replays, 1-1" in summary
    assert "| Scored the first KO | 1 | 1 (100%) |" in summary


def test_leaves_out_graphs_the_player_has_no_battle_for(
    site: FakeSite, run: Callable[..., int], tmp_path: Path
) -> None:
    site.add(battle_log("Blue", forfeit=True))  # never won, never lost a battle played out
    assert run() == 0
    names = {p.name for p in tmp_path.glob("03-*.png")}
    assert names == {"03-match-longest.png"}


def test_many_battles_are_split_over_several_images(
    site: FakeSite, run: Callable[..., int], tmp_path: Path
) -> None:
    for _ in range(PAGE + 15):  # also more than one page of search results
        site.add(battle_log("$Red_"))
    assert run() == 0
    assert "65 public replays, 65-0" in (tmp_path / "summary.md").read_text(encoding="utf-8")
    assert {p.name for p in tmp_path.glob("02-*.png")} == {
        "02-every-match.png",
        "02-every-match-2.png",
    }


def test_keeps_draft_formats_unless_told_otherwise(site: FakeSite) -> None:
    draft = site.add("")
    tour = site.add("", "smogtours-gen9draft")
    ladder = site.add("", "gen9ou")
    showdown = site.client()
    assert showdown.find("$Red_") == [draft, tour]
    assert showdown.find("$Red_", lambda f: f == "gen9ou") == [ladder]


def test_keeps_to_the_dates_asked_for(site: FakeSite) -> None:
    ids = [site.add("") for _ in range(4)]  # 25 to 28 July
    found = site.client().find("$Red_", since=date(2026, 7, 26), until=date(2026, 7, 27))
    assert found == ids[1:3]


def test_downloads_each_replay_once(site: FakeSite, run: Callable[..., int]) -> None:
    replay = site.add(battle_log("$Red_"))
    run()
    run()
    assert site.requests.count(f"/{replay}.json") == 1
    assert site.requests.count("/users/blue.json") == 1


def test_rating_ignores_ladders_with_few_games_and_missing_accounts(site: FakeSite) -> None:
    showdown = site.client()
    assert best_rating(showdown.ladders("Blue")) == 1512
    assert best_rating(showdown.ladders("Nobody")) is None


def test_skips_a_battle_saved_before_it_ended(
    site: FakeSite, run: Callable[..., int], capsys: pytest.CaptureFixture[str]
) -> None:
    replay = site.add(battle_log("$Red_", finished=False))
    assert run() == 1
    printed = capsys.readouterr()
    assert f"Skipped {replay}: saved before the battle ended." in printed.out
    assert "Nothing to draw." in printed.err
