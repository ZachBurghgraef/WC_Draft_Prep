"""Seam: a practice Battle's stats, from the Battle Server to the two Coaches' pages, once."""

from datetime import timedelta
from typing import Any

from match_fixtures import SERVER, SPECTATOR_VIEW, the_match
from room_fixtures import Room
from sqlalchemy import select

from wcd_api.battles.tables import battles


def practise(room: Room, log: str = SPECTATOR_VIEW, **players: str) -> int:
    body = {"p1": "zachattack", "p2": "mistyw", "spectator_view": log, **players}
    r = room.league.client.post("/battle-server/practice-battles", json=body, headers=SERVER)
    return int(r.status_code)


def take(room: Room, headers: dict[str, str]) -> Any:
    r = room.league.client.post("/me/practice-stats", headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_each_coach_gets_the_stats_once(playing: Room) -> None:
    assert practise(playing) == 200
    stats = take(playing, playing.misty)
    assert (stats["names"], stats["you"]) == ({"p1": "zach", "p2": "misty"}, "p2")
    assert (stats["winner"], stats["margin"]) == ("p1", 1)
    toxic = next(p for p in stats["pokemon"] if p["species"] == "Mon 1")
    assert (toxic["side"], toxic["indirect_kos"], toxic["fainted"]) == ("p2", 1, True)
    assert "set" not in toxic

    assert take(playing, playing.misty) is None
    assert take(playing, playing.zach)["you"] == "p1"
    assert take(playing, playing.league.coach("brock")[1]) is None


def test_is_never_saved_and_leaves_their_match_to_play(playing: Room) -> None:
    practise(playing)
    assert the_match(playing)["result"] is None
    with playing.league.engine.connect() as db:
        assert db.execute(select(battles)).all() == []


def test_only_the_newest_waits_and_not_for_long(playing: Room) -> None:
    practise(playing)
    practise(playing, SPECTATOR_VIEW.partition("|-message|")[0] + "|tie")
    stats = take(playing, playing.zach)
    assert (stats["winner"], stats["margin"]) == (None, 0)
    playing.league.clock.now += timedelta(minutes=31)
    assert take(playing, playing.misty) is None


def test_refuses_what_is_not_a_battle_and_who_may_not_ask(playing: Room) -> None:
    assert practise(playing, "hello") == 409
    client = playing.league.client
    assert client.post("/battle-server/practice-battles", json={}).status_code == 401
    assert client.post("/me/practice-stats").status_code == 401
