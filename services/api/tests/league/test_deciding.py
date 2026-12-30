"""Seam: `schedule/deciding.py`, the only code that writes a Match's result."""

import pytest
from match_fixtures import the_match
from room_fixtures import Room

from wcd_api.schedule import deciding
from wcd_api.schedule.deciding import ScheduleError


def test_a_second_result_is_refused_unless_it_replaces_the_first(playing: Room) -> None:
    now = playing.league.clock()
    zach, misty = playing.zach_slot, playing.misty_slot
    with playing.league.engine.begin() as db:
        deciding.record_result(db, 1, "battle", zach, 2, now)
    with (
        pytest.raises(ScheduleError, match="already has a result"),
        playing.league.engine.begin() as db,
    ):
        deciding.record_result(db, 1, "forfeit", misty, None, now)
    assert the_match(playing)["result"]["winner_slot_id"] == zach

    with playing.league.engine.begin() as db:
        deciding.record_result(db, 1, "forfeit", misty, None, now, replace=True)
    assert the_match(playing)["result"] == {
        "result": "forfeit",
        "winner_slot_id": misty,
        "margin": 3,
    }
    with playing.league.engine.begin() as db:
        deciding.clear_result(db, 1)
    assert the_match(playing)["result"] is None
