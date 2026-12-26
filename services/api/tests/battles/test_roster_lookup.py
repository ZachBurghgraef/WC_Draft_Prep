"""Before a Match, the Battle Server asks whether a Coach may bring their Team."""

from typing import Any

import pytest
from match_fixtures import SERVER, link_names
from room_fixtures import Room

from wcd_api.battles.rosters import held_as
from wcd_api.season.format import DefaultTierList, format_from_dex


def check(room: Room, *team: dict[str, Any], name: str = "Misty W") -> dict[str, Any]:
    r = room.league.client.post(
        "/battle-server/team-check", json={"name": name, "team": list(team)}, headers=SERVER
    )
    assert r.status_code == 200, r.text
    body: dict[str, Any] = r.json()
    return body


MON1, MON2 = {"species": "Mon 1"}, {"species": "Mon 2"}


def test_a_team_from_the_roster_may_play(playing: Room) -> None:
    assert check(playing, MON1, MON2) == {"problems": [], "may_tera": []}


def test_names_every_pokemon_that_is_not_on_the_roster(playing: Room) -> None:
    assert check(playing, MON1, {"species": "Star"}, {"species": "Mon 9"})["problems"] == [
        "Star isn't on your roster.",
        "Mon 9 isn't on your roster.",
    ]


def test_a_free_agent_trade_counts_at_once(playing: Room) -> None:
    r = playing.league.client.post(
        f"/pools/{playing.pool}/trades", json={"drop": "mon2", "add": "mon9"}, headers=playing.misty
    )
    assert r.status_code == 204, r.text
    assert check(playing, MON1, {"species": "Mon 9"})["problems"] == []
    assert check(playing, MON2)["problems"] == ["Mon 2 isn't on your roster."]


def test_says_who_may_terastallize(playing: Room) -> None:
    r = playing.league.client.put(
        f"/pools/{playing.pool}/tera-captains",
        json={"species_ids": ["mon2"]},
        headers=playing.misty,
    )
    assert r.status_code == 204, r.text
    assert check(playing, MON1, MON2)["may_tera"] == [1]


def test_refuses_what_the_league_bans(playing: Room) -> None:
    team: list[dict[str, Any]] = [
        {**MON1, "moves": ["Tackle", "shedtail"]},
        {**MON2, "ability": "Moody"},
    ]
    assert check(playing, *team)["problems"] == [
        "Mon 1: Shed Tail is banned in this league.",
        "Mon 2: Moody is banned in this league.",
    ]


def test_refuses_someone_with_no_pool_or_no_finished_draft(playing: Room) -> None:
    assert check(playing, MON1, name="brock")["problems"] == ["You aren't in a pool this season."]


def test_refuses_a_team_before_the_draft_is_over(room: Room) -> None:
    link_names(room.league)
    assert check(room, MON1)["problems"] == ["Your pool's draft isn't finished."]


FORMES = format_from_dex(
    {
        "format": {"id": "test", "name": "Test"},
        "species": [
            {"id": id_, "name": name, "num": num, "tier": "OU"}
            for id_, name, num in (
                ("gastrodon", "Gastrodon", 423),
                ("rotom", "Rotom", 479),
                ("rotomwash", "Rotom-Wash", 479),
                ("porygon", "Porygon", 137),
                ("porygonz", "Porygon-Z", 474),
                ("urshifu", "Urshifu", 892),
                ("urshifurapidstrike", "Urshifu-Rapid-Strike", 892),
            )
        ],
    },
    DefaultTierList("", {}, {}),
)


@pytest.mark.parametrize(
    ("species", "held", "found"),
    [
        ("Gastrodon-East", "gastrodon", "gastrodon"),
        ("Rotom-Wash", "rotomwash", "rotomwash"),
        ("Rotom-Wash", "rotom", None),
        ("Rotom", "rotomwash", None),
        ("Porygon-Z", "porygon", None),
        ("Urshifu-*", "urshifurapidstrike", "urshifurapidstrike"),
        ("Urshifu-*", "gastrodon", None),
    ],
)
def test_a_forme_is_its_own_pokemon_if_the_tier_list_has_it(
    species: str, held: str, found: str | None
) -> None:
    assert held_as(species, {held}, {"rotom", "rotomwash", "gastrodon"}, FORMES) == found
