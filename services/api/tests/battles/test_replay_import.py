"""Matches played on the main Showdown site: a Coach pastes a replay, and it decides the Match."""

from collections.abc import Iterator
from datetime import date

import httpx
import pytest
from access_fixtures import FakeReplaySite, League
from match_fixtures import SPECTATOR_VIEW, add_match, link_names, tell, the_match
from room_fixtures import Room

from wcd_api.battles.replays import ReplayError, ReplaySite

REPLAY = "gen9draft-1"


@pytest.fixture(autouse=True)
def replays() -> Iterator[dict[str, str]]:
    FakeReplaySite.replays = {REPLAY: SPECTATOR_VIEW}
    yield FakeReplaySite.replays
    FakeReplaySite.replays = {}


@pytest.fixture
def unlinked(room: Room) -> Room:
    """A Match between two Coaches who never linked a Showdown name."""
    room.finish()
    add_match(room, 1, starts=date(2027, 1, 4))
    return room


def attach(room: Room, headers: dict[str, str], replay: str = REPLAY, match: int = 1) -> str:
    """ "ok" or the refusal's code."""
    r = room.league.client.post(
        f"/seasons/{room.season_id}/matches/{match}/replay",
        json={"replay_id": replay},
        headers=headers,
    )
    return "ok" if r.status_code == 201 else str(r.json()["detail"]["code"])


def test_a_replay_decides_the_match_by_whose_roster_each_team_is(unlinked: Room) -> None:
    assert attach(unlinked, unlinked.misty) == "ok"
    match = the_match(unlinked)
    assert (match["result"]["winner_slot_id"], match["result"]["margin"]) == (unlinked.zach_slot, 1)
    r = unlinked.league.client.get(
        f"/leagues/{unlinked.league.league_id}/battles/{match['battle_id']}/stats",
        headers=unlinked.misty,
    ).json()
    assert r["replay_id"] == REPLAY
    seen = {p["species_id"]: p for p in r["pokemon"]}
    assert (seen["mon3"]["kos"], seen["mon3"]["slot_id"]) == (1, unlinked.zach_slot)
    assert seen["mon3"]["set"] is None
    assert seen["mon3"]["revealed"] == {"move: Earthquake": 2}


def test_a_replay_added_to_a_match_can_be_watched_here(unlinked: Room) -> None:
    attach(unlinked, unlinked.misty)
    r = unlinked.league.client.get(
        f"/leagues/{unlinked.league.league_id}/battles/{the_match(unlinked)['battle_id']}",
        headers=unlinked.misty,
    )
    battle = r.json()
    assert (battle["source"], battle["full_log"]) == ("showdown-replay", None)
    assert "|win|p1" in battle["spectator_view"]


def test_accepts_a_pokemon_traded_away_since(unlinked: Room) -> None:
    r = unlinked.league.client.post(
        f"/pools/{unlinked.pool}/trades",
        json={"drop": "mon2", "add": "mon9"},
        headers=unlinked.misty,
    )
    assert r.status_code == 204, r.text
    assert attach(unlinked, unlinked.misty) == "ok"


def test_refuses_a_replay_between_other_teams(unlinked: Room, replays: dict[str, str]) -> None:
    replays["gen9draft-2"] = SPECTATOR_VIEW.replace("Mon 2", "Mon 7")
    r = unlinked.league.client.post(
        f"/seasons/{unlinked.season_id}/matches/1/replay",
        json={"replay_id": "gen9draft-2"},
        headers=unlinked.zach,
    )
    assert r.json()["detail"]["code"] == "wrong-teams"
    assert "Mon 7" in r.json()["detail"]["message"]
    assert the_match(unlinked)["result"] is None


def test_a_replay_with_unclear_sides_goes_by_the_linked_names(
    unlinked: Room, replays: dict[str, str]
) -> None:
    """Both Rosters could have brought these Teams, because Zach traded for what Misty dropped."""
    client = unlinked.league.client
    for headers, drop, add in (
        (unlinked.misty, "mon2", "mon9"),
        (unlinked.zach, "mon3", "mon2"),
        (unlinked.misty, "mon1", "mon3"),
    ):
        r = client.post(
            f"/pools/{unlinked.pool}/trades", json={"drop": drop, "add": add}, headers=headers
        )
        assert r.status_code == 204, r.text
    replays[REPLAY] = "\n".join(
        [
            "|player|p1|Zach Attack|",
            "|player|p2|Misty W|",
            "|poke|p1|Mon 2|",
            "|poke|p2|Mon 3|",
            "|switch|p1a: A|Mon 2|100/100",
            "|switch|p2a: B|Mon 3|100/100",
            "|faint|p2a: B",
            "|win|Zach Attack",
        ]
    )
    assert attach(unlinked, unlinked.misty) == "which-side"
    link_names(unlinked.league)
    assert attach(unlinked, unlinked.misty) == "ok"
    assert the_match(unlinked)["result"]["winner_slot_id"] == unlinked.zach_slot


def test_only_an_admin_may_replace_a_result(playing: Room) -> None:
    """The Battle it replaces stays saved, but its stats stop counting."""
    assert tell(playing)[0] == 201
    assert attach(playing, playing.misty) == "already-decided"
    assert attach(playing, playing.zach) == "ok"
    assert attach(playing, playing.zach) == "ok"  # again, such as after a parser fix
    r = playing.league.client.get(
        f"/seasons/{playing.season_id}/pokemon-stats", headers=playing.misty
    )
    assert {p["battles"] for p in r.json()} == {1}


def test_one_replay_decides_one_match(playing: Room) -> None:
    add_match(playing, 2, starts=date(2027, 1, 11))
    assert attach(playing, playing.misty) == "ok"
    assert attach(playing, playing.misty, match=2) == "replay-used"


def test_refuses_a_coach_from_another_match(playing: Room, league: League) -> None:
    _, brock = league.coach("brock")
    assert attach(playing, brock) == "not-your-match"


def test_a_hidden_match_looks_like_no_match(playing: Room) -> None:
    add_match(playing, 2, kind="rivalry", starts=date(2027, 1, 11))
    assert attach(playing, playing.misty, match=2) == "unknown-match"
    assert attach(playing, playing.misty, match=99) == "unknown-match"
    assert attach(playing, playing.zach, match=2) == "hidden-match"  # zach is the Admin


def test_a_replay_is_asked_for_by_id_never_by_address(playing: Room) -> None:
    assert attach(playing, playing.misty, "gen9draft-404") == "unknown-replay"
    for bad in ("https://example.com/a-1", "../a-1", "a-1?x", "a-1\n"):
        r = playing.league.client.post(
            f"/seasons/{playing.season_id}/matches/1/replay",
            json={"replay_id": bad},
            headers=playing.misty,
        )
        assert r.status_code == 422, bad


def test_reads_showdowns_answer_and_its_errors() -> None:
    def site(answer: httpx.Response) -> ReplaySite:
        return ReplaySite(httpx.Client(transport=httpx.MockTransport(lambda _: answer)))

    good = {"id": "gen9draft-1", "formatid": "gen9draft", "uploadtime": 1700000000, "log": "|win|A"}
    assert site(httpx.Response(200, json=good)).fetch("gen9draft-1").log == "|win|A"
    for answer, code in (
        (httpx.Response(404), "unknown-replay"),
        (httpx.Response(500), "showdown-unavailable"),
        (httpx.Response(200, text="<html>"), "showdown-unavailable"),
    ):
        with pytest.raises(ReplayError) as err:
            site(answer).fetch("gen9draft-1")
        assert err.value.code == code
