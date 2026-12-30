"""M1: Season setup by an Admin. Seam: the HTTP API. Invite Links are in tests/auth."""

from __future__ import annotations

from typing import Any

import pytest
from access_fixtures import League

Json = dict[str, Any]


def create(league: League, name: str = "Season 1") -> Json:
    r = league.client.post(
        f"/admin/leagues/{league.league_id}/seasons", json={"name": name}, headers=league.admin()
    )
    assert r.status_code == 201, r.text
    body: Json = r.json()
    return body


def current(league: League, headers: dict[str, str] | None = None) -> Json:
    r = league.client.get(f"/leagues/{league.league_id}/season", headers=headers or league.admin())
    assert r.status_code == 200, r.text
    body: Json = r.json()
    return body


def save(league: League, season: Json, **changes: Any) -> int:
    body = {"name": season["name"], "settings": {**season["settings"], **changes}}
    r = league.client.put(f"/admin/seasons/{season['id']}", json=body, headers=league.admin())
    return int(r.status_code)


def prices(league: League, season: Json) -> dict[str, tuple[int | None, bool]]:
    r = league.client.get(f"/seasons/{season['id']}/tier-list", headers=league.admin())
    return {e["species_id"]: (e["points"], e["banned"]) for e in r.json()}


def captain_prices(league: League, season: Json) -> dict[str, int | None]:
    r = league.client.get(f"/seasons/{season['id']}/tier-list", headers=league.admin())
    return {e["species_id"]: e["tera_points"] for e in r.json()}


def paste(league: League, season: Json, text: str) -> list[str]:
    r = league.client.post(
        f"/admin/seasons/{season['id']}/tier-list/import",
        json={"text": text, "source": "Our sheet"},
        headers=league.admin(),
    )
    assert r.status_code == 200, r.text
    problems: list[str] = r.json()["problems"]
    return problems


def fill(league: League, pool: Json, slot_ids: list[int]) -> list[int]:
    """Put these Coaches in a Pool. Returns its draft order."""
    r = league.client.put(
        f"/admin/pools/{pool['id']}/order", json={"slot_ids": slot_ids}, headers=league.admin()
    )
    assert r.status_code == 200, r.text
    return [s["slot_id"] for s in r.json()["order"]]


def test_a_league_has_no_season_until_an_admin_makes_one(league: League) -> None:
    r = league.client.get(f"/leagues/{league.league_id}/season", headers=league.admin())
    assert (r.status_code, r.json()) == (200, None)


def test_new_season_defaults_to_the_smogon_gen_9_draft_ruleset(league: League) -> None:
    season = create(league)
    assert season["settings"] == {
        "roster_size": 8,
        "point_budget": 90,
        "pick_timer_seconds": 300,
        "tera_captains": 2,
        "tera_budget": 28,
        "battle_bans": ["Last Respects", "Shed Tail", "Moody"],
        "free_agent_trades": 5,
        "captain_changes": 2,
        "free_captain_replacement": True,
        "last_trade_day": None,
        "deadline_day": 3,
        "deadline_time": "23:59",
        "deadline_zone": "America/New_York",
    }
    assert season["format_id"] == "gen9-singles-6v6"


def test_the_default_tier_list_leaves_unlisted_pokemon_undraftable(league: League) -> None:
    listed = prices(league, create(league))
    assert listed["star"] == (19, False)
    assert listed["koraidon"] == (None, True)
    assert listed["unpriced"] == (None, False)
    assert "glitch" not in listed  # not legal in the format
    assert "retiredmon" not in listed  # in the snapshot, but not in the format
    captains = captain_prices(league, create(league))
    assert (captains["star"], captains["mon1"], captains["mon5"]) == (22, 1, None)


def test_an_admin_prices_and_bans_pokemon(league: League) -> None:
    season = create(league)
    url = f"/admin/seasons/{season['id']}/tier-list"
    for species, body in (
        ("unpriced", {"points": 3, "tera_points": 5, "banned": False}),
        ("star", {"points": 19, "tera_points": None, "banned": True}),
    ):
        assert (
            league.client.put(f"{url}/{species}", json=body, headers=league.admin()).status_code
            == 204
        )
    listed = prices(league, season)
    assert (listed["unpriced"], listed["star"]) == ((3, False), (19, True))
    captains = captain_prices(league, season)
    assert (captains["unpriced"], captains["star"]) == (5, None)
    r = league.client.put(
        f"{url}/missingno",
        json={"points": 1, "tera_points": 1, "banned": False},
        headers=league.admin(),
    )
    assert r.status_code == 404


def test_an_admin_pastes_a_tier_list_and_can_go_back_to_the_default(league: League) -> None:
    season = create(league)
    assert paste(league, season, "Star\t18\nMon 1, 4\n\nKORAIDON, ban\n") == []
    listed = prices(league, season)
    assert (listed["star"], listed["mon1"], listed["koraidon"]) == (
        (18, False),
        (4, False),
        (None, True),
    )
    assert listed["mon2"] == (None, False)  # the pasted list replaces the old one
    assert current(league)["tier_list_source"] == "Our sheet"

    league.client.post(f"/admin/seasons/{season['id']}/tier-list/reset", headers=league.admin())
    assert prices(league, season)["star"] == (19, False)
    assert current(league)["tier_list_source"] == "Test snapshot"


def test_a_pasted_list_can_give_tera_captain_prices(league: League) -> None:
    """A second value is the price as a Tera Captain; a dash or an empty cell means it can't be."""
    season = create(league)
    assert paste(league, season, "Star, 18, 24\nMon 1\t4\t\nMon 2, 3, -\nMon 3, 2\n\t\t\n") == []
    captains = captain_prices(league, season)
    assert [captains[k] for k in ("star", "mon1", "mon2", "mon3")] == [24, None, None, 2]


def test_a_pasted_list_with_mistakes_changes_nothing_and_says_which_lines(league: League) -> None:
    season = create(league)
    before = prices(league, season)
    bad = ["Pikablu, 4", "Star, lots", "Mon 1", "mon-2, 5", "Mon 3, 4, lots", "Mon 4, 1, 2, 3"]
    assert paste(league, season, "\n".join(["Mon 2, 3", *bad])) == bad
    assert prices(league, season) == before


def test_admin_edits_budget_roster_size_pick_timer_and_weekly_deadline(league: League) -> None:
    season = create(league)
    changes = {
        "point_budget": 100,
        "roster_size": 9,
        "pick_timer_seconds": 120,
        "deadline_day": 4,
        "deadline_time": "18:00",
        "deadline_zone": "America/Chicago",
    }
    assert save(league, season, **changes) == 204
    assert current(league)["settings"].items() >= changes.items()


@pytest.mark.parametrize(
    ("change", "status"),
    [
        ({"roster_size": 0}, 422),
        ({"pick_timer_seconds": 1}, 422),
        ({"deadline_time": "25:00"}, 422),
        ({"deadline_zone": "Kanto/Pallet"}, 409),
    ],
)
def test_settings_that_make_no_sense_are_refused(league: League, change: Json, status: int) -> None:
    season = create(league)
    assert save(league, season, **change) == status
    assert current(league)["settings"] == season["settings"]


def test_the_next_season_copies_the_last_ones_settings_and_tier_list(league: League) -> None:
    first = create(league)
    save(league, first, point_budget=100)
    paste(league, first, "Star, 7, 9")
    second = create(league, "Season 2")
    assert (second["settings"]["point_budget"], second["tier_list_source"]) == (100, "Our sheet")
    assert prices(league, second)["star"] == (7, False)
    assert captain_prices(league, second)["star"] == 9
    assert current(league)["name"] == "Season 2"


def test_an_admin_fills_the_pools_and_can_move_coaches_between_them(league: League) -> None:
    misty, _ = league.coach("misty")
    brock, brock_headers = league.coach("brock")
    season = create(league)
    (pool_a,) = season["pools"]
    assert pool_a["order"] == []
    everyone = [league.admin_slot_id, misty, brock]
    assert fill(league, pool_a, everyone) == everyone

    pool_b = league.client.post(
        f"/admin/seasons/{season['id']}/pools", json={"name": "Pool B"}, headers=league.admin()
    ).json()
    r = league.client.put(
        f"/admin/pools/{pool_b['id']}/order",
        json={"slot_ids": [brock, misty]},
        headers=league.admin(),
    )
    assert [s["coach_name"] for s in r.json()["order"]] == ["brock", "misty"]
    a, b = current(league)["pools"]
    assert [s["slot_id"] for s in a["order"]] == [league.admin_slot_id]  # moved, not copied
    assert current(league, brock_headers)["my_pool_id"] == b["id"]


def test_shuffling_keeps_the_same_coaches(league: League) -> None:
    slots = [league.coach(name)[0] for name in ("misty", "brock", "erika")]
    (pool,) = create(league)["pools"]
    fill(league, pool, slots)
    r = league.client.post(f"/admin/pools/{pool['id']}/shuffle", headers=league.admin())
    assert {s["slot_id"] for s in r.json()["order"]} == set(slots)


def test_a_draft_time_is_stored_with_its_time_zone(league: League) -> None:
    (pool,) = create(league)["pools"]
    url = f"/admin/pools/{pool['id']}"
    body = {"name": "Pool A", "draft_at": "2027-01-09T19:00:00-05:00"}
    r = league.client.put(url, json=body, headers=league.admin())
    assert r.json()["draft_at"] == "2027-01-10T00:00:00Z"
    body["draft_at"] = "2027-01-09T19:00:00"  # which zone?
    assert league.client.put(url, json=body, headers=league.admin()).status_code == 422


def test_only_admins_change_a_season_and_only_its_league_sees_it(league: League) -> None:
    _, misty = league.coach("misty")
    season = create(league)
    pool = season["pools"][0]["id"]
    for method, url, body in (
        ("POST", f"/admin/leagues/{league.league_id}/seasons", {"name": "Mine"}),
        ("PUT", f"/admin/seasons/{season['id']}", {"name": "x", "settings": season["settings"]}),
        ("PUT", f"/admin/seasons/{season['id']}/tier-list/star", {"points": 1, "banned": False}),
        ("POST", f"/admin/seasons/{season['id']}/tier-list/import", {"text": "Star, 1"}),
        ("POST", f"/admin/seasons/{season['id']}/tier-list/reset", None),
        ("POST", f"/admin/seasons/{season['id']}/pools", {"name": "Pool B"}),
        ("PUT", f"/admin/pools/{pool}", {"name": "x", "draft_at": None}),
        ("DELETE", f"/admin/pools/{pool}", None),
        ("PUT", f"/admin/pools/{pool}/order", {"slot_ids": []}),
        ("POST", f"/admin/pools/{pool}/shuffle", None),
        ("POST", f"/admin/pools/{pool}/draft/start", None),
    ):
        r = league.client.request(method, url, json=body, headers=misty)
        assert r.status_code == 403, url
        assert league.client.request(method, url, json=body).status_code == 401, url

    _, other_admin_slot = league.store.create_league("Other League")
    outsider = league.session("gary", league.store.create_invite(other_admin_slot).token)
    for url in (
        f"/leagues/{league.league_id}/season",
        f"/seasons/{season['id']}/tier-list",
        f"/seasons/{season['id']}/boards",
        f"/pools/{pool}/draft",
    ):
        assert league.client.get(url, headers=misty).status_code == 200, url
        assert league.client.get(url, headers=outsider).status_code == 404, url
    r = league.client.post(f"/admin/pools/{pool}/draft/start", headers=outsider)
    assert r.status_code == 404
