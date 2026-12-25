"""M4: Free Agent Trades. Seam: the HTTP API with a clock the test controls."""

from __future__ import annotations

from datetime import timedelta
from typing import Any

import pytest
from room_fixtures import Room, configure


@pytest.fixture
def drafted(room: Room) -> Room:
    """Zach has star (19) and mon3 (1), Misty has mon1 and mon2 (1 each)."""
    room.finish()
    return room


def trade(room: Room, headers: dict[str, str], drop: str, add: str) -> str:
    """ "ok" or the refusal's code."""
    r = room.league.client.post(
        f"/pools/{room.pool}/trades", json={"drop": drop, "add": add}, headers=headers
    )
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def current(room: Room, slot: int) -> list[str]:
    coach = next(c for c in room.see()["coaches"] if c["slot_id"] == slot)
    return [p["species_id"] for p in coach["current"]]


def trades(room: Room) -> dict[str, Any]:
    body: dict[str, Any] = room.league.client.get(
        f"/seasons/{room.season_id}/trades", headers=room.misty
    ).json()
    return body


def test_a_trade_changes_the_roster_and_the_whole_league_sees_it(drafted: Room) -> None:
    version = drafted.see()["version"]
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert current(drafted, drafted.misty_slot) == ["mon9", "mon2"]
    assert drafted.roster(drafted.misty_slot) == ["mon1", "mon2"]  # the draft board stands
    assert drafted.see()["version"] > version
    seen = trades(drafted)
    assert seen["open"] is True
    assert [(t["coach_name"], t["dropped"], t["added"]) for t in seen["trades"]] == [
        ("misty", "mon1", "mon9")
    ]


def test_a_dropped_pokemon_is_a_free_agent_again(drafted: Room) -> None:
    assert trade(drafted, drafted.zach, "mon3", "mon1") == "taken"
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert trade(drafted, drafted.zach, "mon3", "mon1") == "ok"
    assert trade(drafted, drafted.misty, "mon9", "mon1") == "taken"


def test_coach_to_coach_trades_are_not_possible(drafted: Room) -> None:
    assert trade(drafted, drafted.misty, "mon1", "star") == "taken"
    assert trade(drafted, drafted.misty, "star", "mon9") == "not-on-roster"


def test_only_pokemon_on_the_tier_list_can_be_added(drafted: Room) -> None:
    for species in ("koraidon", "unpriced", "nonsense"):
        assert trade(drafted, drafted.misty, "mon1", species) == "not-draftable"


def test_allows_up_to_five_trades_per_coach(drafted: Room) -> None:
    held = "mon1"
    for n in range(10, 15):
        assert trade(drafted, drafted.misty, held, f"mon{n}") == "ok"
        held = f"mon{n}"
    assert trade(drafted, drafted.misty, held, "mon20") == "no-trades-left"
    assert trade(drafted, drafted.zach, "mon3", "mon20") == "ok"


def priced(waiting: Room, budget: int, **prices: tuple[int, int]) -> Room:
    """A finished Draft with this Point Budget and these prices (normal, as a Tera Captain)."""
    assert configure(waiting.league, waiting.season_id, point_budget=budget) == 204
    for species, (points, tera_points) in prices.items():
        r = waiting.league.client.put(
            f"/admin/seasons/{waiting.season_id}/tier-list/{species}",
            json={"points": points, "tera_points": tera_points, "banned": False},
            headers=waiting.zach,
        )
        assert r.status_code == 204
    assert waiting.admin("start") == "ok"
    waiting.finish()
    return waiting


def points_left(room: Room, slot: int) -> int:
    return next(int(c["points_left"]) for c in room.see()["coaches"] if c["slot_id"] == slot)


def name_captains(room: Room, headers: dict[str, str], *species: str) -> str:
    r = room.league.client.put(
        f"/pools/{room.pool}/tera-captains", json={"species_ids": species}, headers=headers
    )
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def test_roster_must_still_fit_the_budget_after_the_trade(waiting: Room) -> None:
    room = priced(waiting, 20, mon9=(2, 2))
    assert trade(room, room.zach, "mon3", "mon9") == "over-budget"
    assert trade(room, room.zach, "star", "mon9") == "ok"  # the dropped points come back
    assert points_left(room, room.zach_slot) == 17


def test_a_kept_tera_captain_counts_at_its_captain_price(waiting: Room) -> None:
    room = priced(waiting, 23, mon9=(2, 2))
    assert name_captains(room, room.zach, "star") == "ok"  # 22 as a captain, and mon3 is 1
    assert trade(room, room.zach, "mon3", "mon9") == "over-budget"
    assert name_captains(room, room.zach) == "ok"
    assert trade(room, room.zach, "mon3", "mon9") == "ok"
    assert name_captains(room, room.zach, "star") == "roster-over-budget"


def test_dropping_a_tera_captain_gives_back_its_captain_price(waiting: Room) -> None:
    room = priced(waiting, 23, mon9=(22, 25))
    assert trade(room, room.zach, "star", "mon9") == "ok"
    assert trade(room, room.zach, "mon9", "star") == "ok"
    assert name_captains(room, room.zach, "star") == "ok"
    assert points_left(room, room.zach_slot) == 0
    assert trade(room, room.zach, "star", "mon9") == "ok"  # 22 back, at its normal price
    assert points_left(room, room.zach_slot) == 0
    assert name_captains(room, room.zach, "mon9") == "roster-over-budget"


def test_a_cheaper_captain_cannot_be_swapped_out_of_the_budget(waiting: Room) -> None:
    room = priced(waiting, 20, star=(19, 10), mon9=(10, 10))
    assert name_captains(room, room.zach, "star") == "ok"
    assert trade(room, room.zach, "mon3", "mon9") == "ok"
    assert name_captains(room, room.zach) == "roster-over-budget"


def test_trades_wait_for_the_draft_to_end(room: Room) -> None:
    room.pick(room.zach, "star")
    assert trade(room, room.zach, "star", "mon9") == "draft-running"


def test_trades_close_after_the_last_day_in_the_league_s_time_zone(drafted: Room) -> None:
    # The clock starts on Monday 2027-01-04 at noon UTC; the zone is US Eastern.
    assert configure(drafted.league, drafted.season_id, last_trade_day="2027-01-05") == 204
    drafted.league.clock.advance(timedelta(hours=40))  # Tuesday, 11 PM Eastern
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    drafted.league.clock.advance(timedelta(hours=2))
    assert trade(drafted, drafted.misty, "mon9", "mon1") == "trades-closed"
    assert trades(drafted)["open"] is False


def test_dropping_a_tera_captain_opens_that_place(drafted: Room) -> None:
    def captains() -> list[str]:
        coaches = drafted.see()["coaches"]
        found: list[str] = next(
            c["tera_captains"] for c in coaches if c["slot_id"] == drafted.misty_slot
        )
        return found

    assert name_captains(drafted, drafted.misty, "mon1", "mon2") == "ok"
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert captains() == ["mon2"]
    assert name_captains(drafted, drafted.misty, "mon1") == "not-on-roster"
    assert name_captains(drafted, drafted.misty, "mon2", "mon9") == "ok"


def test_the_draft_cannot_be_undone_once_someone_has_traded(drafted: Room) -> None:
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert drafted.admin("undo") == "trades-made"


def test_a_new_season_keeps_the_limit_but_not_the_last_day(drafted: Room) -> None:
    assert (
        configure(
            drafted.league, drafted.season_id, free_agent_trades=3, last_trade_day="2027-01-05"
        )
        == 204
    )
    season = drafted.league.client.post(
        f"/admin/leagues/{drafted.league.league_id}/seasons",
        json={"name": "Season 2"},
        headers=drafted.zach,
    ).json()
    assert season["settings"]["free_agent_trades"] == 3
    assert season["settings"]["last_trade_day"] is None


def test_other_leagues_cannot_see_or_make_trades(drafted: Room) -> None:
    store = drafted.league.store
    _, slot = store.create_league("Other League")
    outsider = drafted.league.session("gary", store.create_invite(slot).token)
    assert trade(drafted, outsider, "mon1", "mon9") == "unknown-season"
    r = drafted.league.client.get(f"/seasons/{drafted.season_id}/trades", headers=outsider)
    assert r.status_code == 404
