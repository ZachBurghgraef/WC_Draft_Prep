"""Changing Tera Captains after the Draft: two per Coach. Seam: the HTTP API with a clock the test
controls."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Any

import pytest
from match_fixtures import add_match
from room_fixtures import Room, configure


@pytest.fixture
def drafted(waiting: Room) -> Room:
    """Misty has mon1, mon2, mon3 and mon4, with mon1 and mon2 as Tera Captains."""
    room = waiting
    assert configure(room.league, room.season_id, roster_size=4) == 204
    assert room.admin("start") == "ok"
    for headers, species, captain in (
        (room.zach, "star", False),
        (room.misty, "mon1", True),
        (room.misty, "mon2", True),
        (room.zach, "mon6", False),
        (room.zach, "mon7", False),
        (room.misty, "mon3", False),
        (room.misty, "mon4", False),
        (room.zach, "mon8", False),
    ):
        assert room.pick(headers, species, captain=captain) == "ok"
    assert room.see()["status"] == "done"
    return room


def name_captains(room: Room, headers: dict[str, str], *species: str) -> str:
    """ "ok" or the refusal's code."""
    r = room.league.client.put(
        f"/pools/{room.pool}/tera-captains", json={"species_ids": species}, headers=headers
    )
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def trade(room: Room, headers: dict[str, str], drop: str, add: str) -> str:
    r = room.league.client.post(
        f"/pools/{room.pool}/trades", json={"drop": drop, "add": add}, headers=headers
    )
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def misty(room: Room) -> dict[str, Any]:
    coach: dict[str, Any] = next(
        c for c in room.see()["coaches"] if c["slot_id"] == room.misty_slot
    )
    return coach


def used(room: Room) -> tuple[int, int]:
    """Changes that count, and how many are free from here."""
    coach = misty(room)
    return coach["captain_changes_made"], coach["free_captains"]


def test_two_changes_after_the_draft_and_no_more(drafted: Room) -> None:
    assert used(drafted) == (0, 0)  # captains chosen while drafting aren't changes
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert name_captains(drafted, drafted.misty, "mon1", "mon4") == "ok"
    assert used(drafted) == (2, 0)
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "no-captain-changes-left"
    assert misty(drafted)["tera_captains"] == ["mon1", "mon4"]
    assert trade(drafted, drafted.misty, "mon3", "mon9") == "ok"  # trades have their own limit


def test_replacing_both_at_once_uses_both(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon3", "mon4") == "ok"
    assert used(drafted) == (2, 0)


def test_saving_the_same_captains_uses_nothing(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon2", "mon1") == "ok"
    assert used(drafted) == (0, 0)


def test_taking_one_off_is_free_but_filling_the_place_again_is_not(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon1") == "ok"
    assert used(drafted) == (0, 0)
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert used(drafted) == (1, 0)


def test_a_captain_traded_away_is_replaced_for_free(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert name_captains(drafted, drafted.misty, "mon1", "mon4") == "ok"
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert used(drafted) == (2, 1)
    assert name_captains(drafted, drafted.misty, "mon4", "mon9") == "ok"
    assert used(drafted) == (2, 0)


def test_a_season_can_make_replacements_count(drafted: Room) -> None:
    changed = configure(
        drafted.league, drafted.season_id, captain_changes=1, free_captain_replacement=False
    )
    assert changed == 204
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert name_captains(drafted, drafted.misty, "mon2", "mon9") == "ok"
    assert used(drafted) == (1, 0)
    assert name_captains(drafted, drafted.misty, "mon2", "mon3") == "no-captain-changes-left"


def test_places_never_used_are_filled_for_free(room: Room) -> None:
    room.finish()
    assert used(room) == (0, 2)
    assert name_captains(room, room.misty, "mon1", "mon2") == "ok"
    assert used(room) == (0, 0)


def test_changes_close_with_trades_but_free_ones_do_not(drafted: Room) -> None:
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    assert configure(drafted.league, drafted.season_id, last_trade_day="2027-01-03") == 204
    assert name_captains(drafted, drafted.misty, "mon3", "mon4") == "trades-closed"
    assert name_captains(drafted, drafted.misty, "mon2", "mon3") == "ok"


def test_a_change_after_the_weekly_deadline_counts_from_the_next_week(drafted: Room) -> None:
    add_match(drafted, 1, starts=date(2027, 1, 4))
    add_match(drafted, 2, starts=date(2027, 1, 11))
    drafted.league.clock.advance(timedelta(days=4))  # Friday
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert name_captains(drafted, drafted.misty, "mon1", "mon4") == "ok"
    assert misty(drafted)["tera_captains"] == ["mon1", "mon2"]
    assert misty(drafted)["upcoming_captains"] == ["mon1", "mon4"]
    drafted.league.clock.advance(timedelta(days=3))
    assert misty(drafted)["tera_captains"] == ["mon1", "mon4"]


def test_the_league_sees_every_change(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert trade(drafted, drafted.misty, "mon1", "mon9") == "ok"
    seen = drafted.league.client.get(
        f"/seasons/{drafted.season_id}/trades", headers=drafted.zach
    ).json()
    assert [(c["coach_name"], c["dropped"], c["added"]) for c in seen["captain_changes"]] == [
        ("misty", "mon2", "mon3")
    ]


def test_reopening_the_draft_starts_the_count_again(drafted: Room) -> None:
    assert name_captains(drafted, drafted.misty, "mon1", "mon3") == "ok"
    assert drafted.admin("undo") == "ok"
    assert drafted.admin("resume") == "ok"
    assert drafted.pick(drafted.zach, "mon8") == "ok"
    assert used(drafted) == (0, 0)
