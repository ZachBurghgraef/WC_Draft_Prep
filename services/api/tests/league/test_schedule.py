"""M4: an Admin enters the Schedule, Forfeits and corrections. Seams: a list of Coaches in and weeks
of Pairings out, and the HTTP API."""

from collections import Counter
from datetime import UTC, date, datetime
from typing import Any

import pytest
from match_fixtures import add_match, tell, the_match
from room_fixtures import Room
from sqlalchemy import insert, select

from wcd_api.battles.tables import battles
from wcd_api.schedule.rules import round_robin
from wcd_api.schedule.tables import matches, postponements


def ask(room: Room, method: str, path: str, body: Any = None, *, by: str = "zach") -> Any:
    """The answer, or the refusal's code."""
    r = room.league.client.request(
        method, f"/admin/seasons/{room.season_id}{path}", json=body, headers=getattr(room, by)
    )
    if r.status_code == 204:
        return "ok"
    return r.json() if r.status_code == 200 else r.json()["detail"]["code"]


def schedule(room: Room, *, by: str = "zach") -> list[dict[str, Any]]:
    r = room.league.client.get(f"/seasons/{room.season_id}/schedule", headers=getattr(room, by))
    found: list[dict[str, Any]] = r.json()
    return found


def week(starts_on: str, *pairs: dict[str, int], kind: str = "regular") -> dict[str, Any]:
    return {"kind": kind, "starts_on": starts_on, "matches": list(pairs)}


def pair(room: Room, match_id: int | None = None) -> dict[str, Any]:
    return {"match_id": match_id, "slot_a_id": room.zach_slot, "slot_b_id": room.misty_slot}


def save(room: Room, *weeks: dict[str, Any], by: str = "zach") -> Any:
    return ask(room, "PUT", "/schedule", {"weeks": list(weeks)}, by=by)


def standing(room: Room) -> dict[int, tuple[int, int, int]]:
    r = room.league.client.get(f"/seasons/{room.season_id}/standings", headers=room.zach)
    [pool] = r.json()
    return {s["slot_id"]: (s["wins"], s["losses"], s["differential"]) for s in pool["rows"]}


# --- Round robin --------------------------------------------------------------------------------


@pytest.mark.parametrize("coaches", [2, 3, 8, 9])
def test_round_robin_pairs_every_coach_once(coaches: int) -> None:
    pairs = Counter(
        frozenset((p.slot_a_id, p.slot_b_id)) for w in round_robin(range(coaches)) for p in w
    )
    assert len(pairs) == coaches * (coaches - 1) // 2
    assert set(pairs.values()) == {1}


@pytest.mark.parametrize("coaches", [8, 9])
def test_nobody_plays_twice_in_a_week_and_an_odd_one_sits_out(coaches: int) -> None:
    weeks = round_robin(range(coaches))
    assert len(weeks) == (7 if coaches == 8 else 9)
    for w in weeks:
        playing = [slot for p in w for slot in (p.slot_a_id, p.slot_b_id)]
        assert len(playing) == len(set(playing)) == 8


@pytest.mark.parametrize("coaches", [0, 1])
def test_too_few_coaches_have_nobody_to_play(coaches: int) -> None:
    assert [p for w in round_robin(range(coaches)) for p in w] == []


def test_the_suggestion_has_every_pool_and_saves_nothing(playing: Room) -> None:
    assert ask(playing, "GET", "/round-robin") == [
        [{"slot_a_id": playing.zach_slot, "slot_b_id": playing.misty_slot}]
    ]
    assert len(schedule(playing)) == 1


# --- Entering it --------------------------------------------------------------------------------


def test_admin_supplied_schedule_is_used_as_is(room: Room) -> None:
    assert (
        save(
            room,
            week("2027-01-04", pair(room)),
            week("2027-01-11", pair(room), kind="rivalry"),
            week("2027-01-25", kind="catch-up"),
        )
        == "ok"
    )
    found = schedule(room)
    assert [(w["number"], w["kind"], w["starts_on"], len(w["matches"])) for w in found] == [
        (1, "regular", "2027-01-04", 1),
        (2, "rivalry", "2027-01-11", 1),
        (3, "catch-up", "2027-01-25", 0),
    ]
    assert schedule(room, by="misty")[1]["matches"] == []  # it's hidden, as ever


def test_changing_it_keeps_the_matches_that_stay(playing: Room) -> None:
    assert tell(playing)[0] == 201
    decided = the_match(playing)
    # The Match moves to week 2, and week 1 gets another.
    assert (
        save(playing, week("2027-01-04", pair(playing)), week("2027-01-11", pair(playing, 1)))
        == "ok"
    )
    first, second = schedule(playing)
    assert first["matches"][0]["result"] is None
    assert second["matches"] == [decided]
    # And back, with one week fewer.
    assert save(playing, week("2027-01-04", pair(playing, 1))) == "ok"
    [only] = schedule(playing)
    assert only["matches"] == [decided]


def test_a_new_opponent_makes_it_a_new_match(playing: Room) -> None:
    brock, _ = playing.league.coach("brock")
    changed = {**pair(playing, 1), "slot_b_id": brock}
    assert save(playing, week("2027-01-04", changed)) == "not-in-a-pool"
    assert the_match(playing)["id"] == 1  # nothing changed


def test_a_decided_match_cannot_be_dropped(playing: Room) -> None:
    assert tell(playing)[0] == 201
    assert save(playing, week("2027-01-04", pair(playing))) == "already-decided"
    assert save(playing) == "already-decided"
    assert the_match(playing)["result"] is not None
    assert ask(playing, "DELETE", "/matches/1/result") == "ok"
    assert save(playing) == "ok"
    assert schedule(playing) == []


def test_a_match_that_is_gone_or_named_twice_means_the_page_is_old(playing: Room) -> None:
    assert save(playing, week("2027-01-04", pair(playing, 99))) == "schedule-changed"
    twice = week("2027-01-04", pair(playing, 1), pair(playing, 1))
    assert save(playing, twice) == "schedule-changed"


def test_a_week_that_something_was_postponed_from_stays(playing: Room) -> None:
    add_match(playing, 2, starts=date(2027, 1, 11))
    with playing.league.engine.begin() as db:
        at = datetime(2027, 1, 12, tzinfo=UTC)
        db.execute(insert(postponements).values(match_id=1, from_week_id=2, reason="agreed", at=at))
    assert save(playing, week("2027-01-04", pair(playing, 1))) == "week-in-use"
    # Dropping the Match drops its Postponements too.
    assert save(playing, week("2027-01-04")) == "ok"


def test_weeks_go_in_order_and_the_catch_up_week_is_last(room: Room) -> None:
    same_day = [week("2027-01-04"), week("2027-01-04")]
    assert save(room, *same_day) == "weeks-out-of-order"
    early = [week("2027-01-04", kind="catch-up"), week("2027-01-11")]
    assert save(room, *early) == "catch-up-not-last"
    alone = {"slot_a_id": room.zach_slot, "slot_b_id": room.zach_slot}
    assert save(room, week("2027-01-04", alone)) == "same-coach"
    assert schedule(room) == []


# --- Results by hand ----------------------------------------------------------------------------


def test_a_forfeit_counts_as_three(playing: Room) -> None:
    playing.league.clock.now = datetime(2027, 1, 11, 5, tzinfo=UTC)  # after the deadline
    body = {"result": "forfeit", "winner_slot_id": playing.misty_slot, "margin": 6}
    assert ask(playing, "PUT", "/matches/1/result", body) == "ok"
    assert the_match(playing)["result"] == {
        "result": "forfeit",
        "winner_slot_id": playing.misty_slot,
        "margin": 3,
    }
    assert standing(playing) == {playing.misty_slot: (1, 0, 3), playing.zach_slot: (0, 1, -3)}


def test_both_can_forfeit(playing: Room) -> None:
    playing.league.clock.now = datetime(2027, 1, 11, 5, tzinfo=UTC)  # after the deadline
    assert ask(playing, "PUT", "/matches/1/result", {"result": "double-forfeit"}) == "ok"
    assert set(standing(playing).values()) == {(0, 1, -3)}


def test_a_correction_keeps_the_battles_stats_and_a_forfeit_does_not(playing: Room) -> None:
    assert tell(playing)[0] == 201
    stats = f"/seasons/{playing.season_id}/pokemon-stats"

    def counted() -> int:
        return len(playing.league.client.get(stats, headers=playing.misty).json())

    body = {"result": "admin", "winner_slot_id": playing.misty_slot, "margin": 1}
    assert ask(playing, "PUT", "/matches/1/result", body) == "ok"
    assert the_match(playing)["result"] == body
    assert standing(playing)[playing.misty_slot] == (1, 0, 1)
    assert (the_match(playing)["battle_id"], counted()) == (1, 4)

    body = {"result": "forfeit", "winner_slot_id": playing.misty_slot}
    assert ask(playing, "PUT", "/matches/1/result", body) == "ok"
    assert (the_match(playing)["battle_id"], counted()) == (None, 0)


def test_clearing_a_result_means_it_is_still_to_be_played(playing: Room) -> None:
    assert tell(playing)[0] == 201
    assert ask(playing, "DELETE", "/matches/1/result") == "ok"
    match = the_match(playing)
    assert (match["result"], match["battle_id"]) == (None, None)
    with playing.league.engine.connect() as db:
        assert db.execute(select(battles.c.match_id)).scalars().all() == [None]  # kept
        assert db.execute(select(matches.c.decided_at)).scalars().all() == [None]
    # The next Battle decides it.
    assert tell(playing, started_at="2027-01-05T18:00:00Z")[0] == 201
    assert the_match(playing)["result"]["result"] == "battle"


def test_a_result_has_to_make_sense(playing: Room) -> None:
    def refused(**body: Any) -> Any:
        return ask(playing, "PUT", "/matches/1/result", body)

    assert refused(result="forfeit") == "wrong-winner"
    assert refused(result="forfeit", winner_slot_id=999) == "wrong-winner"
    winner = playing.zach_slot
    assert refused(result="double-forfeit", winner_slot_id=winner) == "wrong-winner"
    assert refused(result="admin", winner_slot_id=winner) == "no-margin"
    assert ask(playing, "PUT", "/matches/9/result", {"result": "double-forfeit"}) == "unknown-match"
    assert the_match(playing)["result"] is None


def test_a_hidden_match_has_no_result(playing: Room) -> None:
    add_match(playing, 2, kind="rivalry", starts=date(2027, 2, 1))
    assert ask(playing, "PUT", "/matches/2/result", {"result": "double-forfeit"}) == "hidden-match"
    assert ask(playing, "DELETE", "/matches/2/result") == "hidden-match"


@pytest.mark.parametrize(
    ("method", "path", "body"),
    [
        ("GET", "/round-robin", None),
        ("PUT", "/schedule", {"weeks": []}),
        ("PUT", "/matches/1/result", {"result": "double-forfeit"}),
        ("DELETE", "/matches/1/result", None),
    ],
)
def test_only_admins(playing: Room, method: str, path: str, body: Any) -> None:
    assert ask(playing, method, path, body, by="misty") == "admins-only"
    stranger = playing.league.client.request(
        method, f"/admin/seasons/{playing.season_id}{path}", json=body
    )
    assert stranger.status_code == 401
    assert len(schedule(playing)) == 1
