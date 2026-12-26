"""Correcting a Season's rules once its Drafts are finished (ADR 0015). Seam: the HTTP API.
Zach drafted Star (19, or 22 as a Tera Captain) and Mon 3; Misty has Mon 1 and Mon 2."""

from __future__ import annotations

from typing import Any

import pytest
from room_fixtures import Room


@pytest.fixture
def drafted(room: Room) -> Room:
    room.finish()
    return room


def correct(room: Room, **changes: Any) -> int:
    client = room.league.client
    season = client.get(f"/seasons/{room.season_id}", headers=room.zach).json()
    body = {"name": season["name"], "settings": {**season["settings"], **changes}}
    r = client.put(f"/admin/seasons/{room.season_id}", json=body, headers=room.zach)
    return int(r.status_code)


def price(room: Room, species: str, points: int | None, tera: int | None, ban: bool = False) -> int:
    r = room.league.client.put(
        f"/admin/seasons/{room.season_id}/tier-list/{species}",
        json={"points": points, "tera_points": tera, "banned": ban},
        headers=room.zach,
    )
    return int(r.status_code)


def name_captains(room: Room, *species: str) -> int:
    r = room.league.client.put(
        f"/pools/{room.pool}/tera-captains", json={"species_ids": species}, headers=room.zach
    )
    return int(r.status_code)


def problems(room: Room) -> list[list[str]]:
    return [c["problems"] for c in room.see()["coaches"]]


def rules_fixed(room: Room) -> bool:
    r = room.league.client.get(f"/seasons/{room.season_id}", headers=room.zach)
    return bool(r.json()["rules_fixed"])


def test_the_rules_open_again_only_when_every_pool_has_finished(room: Room) -> None:
    client = room.league.client
    assert rules_fixed(room)
    r = client.post(
        f"/admin/seasons/{room.season_id}/pools", json={"name": "Pool B"}, headers=room.zach
    )
    pool_b = r.json()["id"]
    room.finish()
    assert rules_fixed(room)  # Pool B has yet to draft under the same rules
    assert correct(room, point_budget=100) == 409
    assert price(room, "star", 10, 10) == 409
    assert client.delete(f"/admin/pools/{pool_b}", headers=room.zach).status_code == 204
    assert not rules_fixed(room)
    assert correct(room, point_budget=100) == 204
    assert price(room, "star", 10, 10) == 204


def test_taking_back_the_last_pick_fixes_the_rules_again(drafted: Room) -> None:
    assert correct(drafted, point_budget=100) == 204
    assert drafted.admin("undo") == "ok"
    assert correct(drafted, point_budget=90) == 409


@pytest.mark.parametrize("size", [1, 3])
def test_a_new_roster_size_leaves_the_draft_as_it_was(drafted: Room, size: int) -> None:
    before = drafted.see()
    assert problems(drafted) == [[], []]
    assert correct(drafted, roster_size=size) == 204
    after = drafted.see()
    assert after["status"] == "done"
    for then, now in zip(before["coaches"], after["coaches"], strict=True):
        assert now["problems"] == [f"It has 2 Pokémon; the rules say {size}."]
        assert {**now, "problems": []} == then
    assert correct(drafted, roster_size=2) == 204
    assert problems(drafted) == [[], []]


def test_a_draft_reopened_after_a_correction_ends_at_the_size_it_began_with(drafted: Room) -> None:
    assert correct(drafted, roster_size=3) == 204
    assert drafted.admin("undo") == "ok"
    assert drafted.admin("resume") == "ok"
    assert drafted.pick(drafted.zach, "mon4") == "ok"
    assert drafted.see()["status"] == "done"


def test_a_roster_says_every_limit_it_is_over(drafted: Room) -> None:
    assert name_captains(drafted, "star", "mon3") == 204
    spent = 90 - drafted.see()["coaches"][0]["points_left"]
    assert correct(drafted, point_budget=5, tera_captains=1, tera_budget=20) == 204
    assert problems(drafted)[0] == [
        f"It costs {spent} points; the budget is 5.",
        "It has 2 Tera Captains; the limit is 1.",
        f"Its Tera Captains cost {spent} points together; the limit is 20.",
    ]
    assert drafted.roster(drafted.zach_slot) == ["star", "mon3"]  # nothing is taken away


def test_picks_keep_the_points_paid_but_captains_follow_the_tier_list(drafted: Room) -> None:
    def left() -> int:
        return int(drafted.see()["coaches"][0]["points_left"])

    before = left()
    assert price(drafted, "star", 27, 28) == 204
    assert left() == before
    assert name_captains(drafted, "star") == 204
    assert left() == before + 19 - 28
    assert price(drafted, "star", 27, 24) == 204
    assert left() == before + 19 - 24


def test_a_captain_without_a_price_and_a_banned_pokemon_are_named(drafted: Room) -> None:
    assert name_captains(drafted, "star") == 204
    assert price(drafted, "star", 19, None) == 204
    assert price(drafted, "mon1", 1, 1, ban=True) == 204
    assert problems(drafted) == [
        ["Star can't be a Tera Captain."],
        ["Mon 1 can't be drafted this season."],
    ]


def test_a_past_season_stays_open_to_its_league_and_changes_alone(drafted: Room) -> None:
    league, client = drafted.league, drafted.league.client
    seasons = f"/leagues/{league.league_id}/seasons"
    new = client.post(f"/admin{seasons}", json={"name": "Season 2"}, headers=drafted.zach).json()
    assert client.get(seasons, headers=drafted.misty).json() == [
        {"id": new["id"], "name": "Season 2"},
        {"id": drafted.season_id, "name": "Season 1"},
    ]
    assert correct(drafted, point_budget=5) == 204
    now = client.get(f"/leagues/{league.league_id}/season", headers=drafted.misty).json()
    assert (now["id"], now["settings"]["point_budget"]) == (new["id"], 90)
    assert problems(drafted)[0] != []

    _, other_slot = league.store.create_league("Other League")
    outsider = league.session("gary", league.store.create_invite(other_slot).token)
    for url in (seasons, f"/seasons/{drafted.season_id}"):
        assert client.get(url, headers=outsider).status_code == 404
        assert client.get(url).status_code == 401
