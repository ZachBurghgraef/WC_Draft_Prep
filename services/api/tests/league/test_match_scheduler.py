"""M4: agreeing when a Match is played, and postponing it. Seams: the HTTP API, and the check that
runs every minute."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from match_fixtures import SERVER, add_match, tell, the_match
from room_fixtures import Room
from sqlalchemy import insert, select, update

from wcd_api.schedule.store import ScheduleStore
from wcd_api.schedule.tables import match_offers, matches, postponements

SATURDAY = "2027-01-09T19:00:00Z"
AFTER_THE_DEADLINE = datetime(2027, 1, 11, 5, tzinfo=UTC)  # Sunday 11:59 PM Eastern


@pytest.fixture
def two_weeks(playing: Room) -> Room:
    """A second week, with no Match in it that these tests use."""
    add_match(playing, 2, starts=date(2027, 1, 11))
    with playing.league.engine.begin() as db:
        db.execute(matches.delete().where(matches.c.id == 2))
    return playing


def ask(room: Room, by: str, method: str, step: str, *, admin: bool = False, **body: Any) -> str:
    """ "ok" or the refusal's code."""
    path = f"/seasons/{room.season_id}/matches/1/{step}"
    r = room.league.client.request(
        method,
        f"/admin{path}" if admin else path,
        json=body or None,
        headers=getattr(room, by),
    )
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def time(room: Room, by: str, at: str = SATURDAY) -> str:
    return ask(room, by, "PUT", "time", plays_at=at)


def postpone(room: Room, by: str) -> str:
    return ask(room, by, "POST", "postpone")


def match_in(room: Room, number: int, by: str = "zach") -> dict[str, Any] | None:
    r = room.league.client.get(f"/seasons/{room.season_id}/schedule", headers=getattr(room, by))
    week = next(w for w in r.json() if w["number"] == number)
    return next((m for m in week["matches"] if m["id"] == 1), None)


def check_windows(room: Room) -> None:
    store = ScheduleStore(room.league.engine, clock=room.league.clock)
    store.postpone_missed(room.league.seasons.season)


def reasons(room: Room) -> list[str]:
    with room.league.engine.connect() as db:
        return list(db.execute(select(postponements.c.reason)).scalars())


# --- A time -------------------------------------------------------------------------------------


def test_a_time_is_agreed_once_both_coaches_said_it(playing: Room) -> None:
    assert time(playing, "zach") == "ok"
    match = the_match(playing)
    assert match["plays_at"] is None
    assert match["offer"] == {"slot_id": playing.zach_slot, "plays_at": SATURDAY}
    assert time(playing, "misty") == "ok"
    match = the_match(playing)
    assert (match["plays_at"], match["offer"]) == (SATURDAY, None)


def test_another_time_is_a_new_suggestion(playing: Room) -> None:
    sunday = "2027-01-10T19:00:00Z"
    time(playing, "zach")
    time(playing, "misty", sunday)
    match = the_match(playing)
    assert match["plays_at"] is None
    assert match["offer"] == {"slot_id": playing.misty_slot, "plays_at": sunday}
    # Saying your own time twice doesn't agree to it.
    time(playing, "misty", sunday)
    assert the_match(playing)["plays_at"] is None


def test_an_agreed_time_stands_until_both_change_it(playing: Room) -> None:
    time(playing, "zach")
    time(playing, "misty")
    time(playing, "misty", "2027-01-10T19:00:00Z")
    assert the_match(playing)["plays_at"] == SATURDAY
    time(playing, "zach", "2027-01-10T19:00:00Z")
    assert the_match(playing)["plays_at"] == "2027-01-10T19:00:00Z"


@pytest.mark.parametrize("by", ["zach", "misty"])
def test_a_suggestion_can_be_turned_down_or_taken_back(playing: Room, by: str) -> None:
    time(playing, "zach")
    assert ask(playing, by, "DELETE", "offer") == "ok"
    assert the_match(playing)["offer"] is None


def test_a_time_has_to_be_ahead(playing: Room) -> None:
    assert time(playing, "zach", "2027-01-04T11:00:00Z") == "time-passed"


def test_only_the_two_coaches_can_change_a_match(playing: Room) -> None:
    _, brock = playing.league.coach("brock")
    time(playing, "zach")
    base = f"/seasons/{playing.season_id}"
    for method, step, body in (
        ("PUT", "time", {"plays_at": SATURDAY}),
        ("POST", "postpone", None),
        ("DELETE", "offer", None),
    ):
        r = playing.league.client.request(
            method, f"{base}/matches/1/{step}", json=body, headers=brock
        )
        assert r.json()["detail"]["code"] == "not-your-match"
    # Nor does he see what was suggested, because it says when someone is free.
    r = playing.league.client.get(f"{base}/schedule", headers=brock)
    assert r.json()[0]["matches"][0]["offer"] is None


def test_a_decided_match_needs_no_time(playing: Room) -> None:
    time(playing, "zach")
    assert tell(playing)[0] == 201
    assert the_match(playing)["offer"] is None
    assert time(playing, "misty") == "already-decided"
    assert postpone(playing, "misty") == "already-decided"
    assert ask(playing, "zach", "POST", "postpone", admin=True) == "already-decided"


def test_leaving_the_league_takes_your_suggestion_with_you(playing: Room) -> None:
    time(playing, "misty")
    assert playing.league.client.delete("/me", headers=playing.misty).status_code == 204
    with playing.league.engine.connect() as db:
        assert db.execute(select(match_offers)).all() == []


# --- Postponing ---------------------------------------------------------------------------------


def test_both_coaches_agree_to_postpone(two_weeks: Room) -> None:
    time(two_weeks, "zach")
    time(two_weeks, "misty")
    assert postpone(two_weeks, "misty") == "ok"
    match = the_match(two_weeks)
    assert match["offer"] == {"slot_id": two_weeks.misty_slot, "plays_at": None}
    assert (match["postponements"], match["plays_at"]) == (0, SATURDAY)

    assert postpone(two_weeks, "zach") == "ok"
    assert match_in(two_weeks, 1) is None
    moved = match_in(two_weeks, 2)
    assert moved is not None
    assert (moved["postponements"], moved["plays_at"], moved["offer"]) == (1, None, None)
    assert reasons(two_weeks) == ["agreed"]


def test_agreeing_to_a_time_does_not_answer_a_postponement(two_weeks: Room) -> None:
    postpone(two_weeks, "misty")
    time(two_weeks, "zach")
    match = the_match(two_weeks)
    assert (match["postponements"], match["plays_at"]) == (0, None)
    assert match["offer"]["slot_id"] == two_weeks.zach_slot


def test_after_the_deadline_only_an_admin_can_postpone(two_weeks: Room) -> None:
    postpone(two_weeks, "misty")
    two_weeks.league.clock.now = AFTER_THE_DEADLINE
    assert postpone(two_weeks, "zach") == "deadline-passed"
    assert ask(two_weeks, "misty", "POST", "postpone", admin=True) == "admins-only"
    assert ask(two_weeks, "zach", "POST", "postpone", admin=True) == "ok"
    assert match_in(two_weeks, 2) is not None
    assert reasons(two_weeks) == ["admin"]


def test_there_has_to_be_a_later_week(playing: Room) -> None:
    assert postpone(playing, "zach") == "no-later-week"
    assert ask(playing, "zach", "POST", "postpone", admin=True) == "no-later-week"


def test_it_skips_weeks_that_are_over(two_weeks: Room) -> None:
    with two_weeks.league.engine.begin() as db:
        db.execute(
            insert(matches.metadata.tables["week"]).values(
                id=3,
                season_id=two_weeks.season_id,
                number=3,
                kind="catch-up",
                starts_on=date(2027, 1, 18),
            )
        )
    two_weeks.league.clock.now = datetime(2027, 1, 19, tzinfo=UTC)
    assert ask(two_weeks, "zach", "POST", "postpone", admin=True) == "ok"
    assert match_in(two_weeks, 3) is not None


def test_a_match_postponed_into_a_hidden_week_is_no_secret(playing: Room) -> None:
    add_match(playing, 2, kind="rivalry", starts=date(2027, 1, 11))
    postpone(playing, "zach")
    postpone(playing, "misty")
    r = playing.league.client.get(f"/seasons/{playing.season_id}/schedule", headers=playing.misty)
    week = r.json()[1]
    assert (week["hidden"], [m["id"] for m in week["matches"]]) == (True, [1])
    assert time(playing, "misty") == "ok"
    # They can play it early, and it's the one that counts, not the secret one.
    found = playing.league.client.get(
        "/battle-server/match", params={"p1": "Zach Attack", "p2": "Misty W"}, headers=SERVER
    )
    assert found.status_code == 200
    assert tell(playing)[0] == 201
    with playing.league.engine.connect() as db:
        decided = select(matches.c.id).where(matches.c.result.is_not(None))
        assert db.execute(decided).scalars().all() == [1]


# --- The Match Window ---------------------------------------------------------------------------


def test_match_not_played_in_its_window_is_postponed(two_weeks: Room) -> None:
    time(two_weeks, "zach")
    time(two_weeks, "misty")
    agreed = datetime.fromisoformat(SATURDAY)
    two_weeks.league.clock.now = agreed + timedelta(hours=5)
    check_windows(two_weeks)
    assert match_in(two_weeks, 1) is not None
    two_weeks.league.clock.now = agreed + timedelta(hours=5, minutes=1)
    check_windows(two_weeks)
    match = match_in(two_weeks, 2)
    assert match is not None
    assert (match["postponements"], match["plays_at"]) == (1, None)
    check_windows(two_weeks)  # once only
    assert reasons(two_weeks) == ["window-missed"]


def test_a_played_match_is_not_postponed(two_weeks: Room) -> None:
    time(two_weeks, "zach")
    time(two_weeks, "misty")
    assert tell(two_weeks)[0] == 201
    two_weeks.league.clock.now = datetime(2027, 1, 10, 12, tzinfo=UTC)
    check_windows(two_weeks)
    assert match_in(two_weeks, 1) is not None
    # Clearing the result doesn't bring the old time back, or it would be postponed right away.
    path = f"/admin/seasons/{two_weeks.season_id}/matches/1/result"
    assert two_weeks.league.client.delete(path, headers=two_weeks.zach).status_code == 204
    check_windows(two_weeks)
    assert reasons(two_weeks) == []


def test_a_missed_match_in_the_last_week_stays_there(playing: Room) -> None:
    time(playing, "zach")
    time(playing, "misty")
    playing.league.clock.now = datetime(2027, 1, 10, 12, tzinfo=UTC)
    check_windows(playing)
    assert (the_match(playing)["postponements"], reasons(playing)) == (0, [])


# --- Forcing a Forfeit --------------------------------------------------------------------------


def forfeit(room: Room) -> str:
    winner = {"result": "forfeit", "winner_slot_id": room.zach_slot}
    return ask(room, "zach", "PUT", "result", admin=True, **winner)


def test_admin_may_force_a_forfeit_after_more_than_two_postponements(playing: Room) -> None:
    for already in range(3):
        assert the_match(playing)["may_forfeit"] is False
        assert forfeit(playing) == "too-early-to-forfeit"
        with playing.league.engine.begin() as db:
            db.execute(
                insert(postponements).values(
                    match_id=1, from_week_id=1, reason="agreed", at=playing.league.clock.now
                )
            )
        assert the_match(playing)["postponements"] == already + 1
    assert the_match(playing)["may_forfeit"] is True
    assert forfeit(playing) == "ok"


def test_or_once_the_deadline_passed_with_no_time(playing: Room) -> None:
    playing.league.clock.now = AFTER_THE_DEADLINE
    assert the_match(playing)["may_forfeit"] is True
    with playing.league.engine.begin() as db:
        db.execute(update(matches).values(plays_at=datetime(2027, 1, 12, tzinfo=UTC)))
    assert forfeit(playing) == "too-early-to-forfeit"


def test_a_result_can_be_corrected_to_a_forfeit(playing: Room) -> None:
    assert tell(playing)[0] == 201
    assert the_match(playing)["may_forfeit"] is True
    assert forfeit(playing) == "ok"


# --- Not built yet: Availability ----------------------------------------------------------------

todo = pytest.mark.todo("M4")


@todo
def test_overlapping_availability_proposes_a_time() -> None: ...


@todo
def test_no_overlap_postpones_automatically() -> None: ...


@todo
def test_missing_the_deadline_is_a_forfeit_with_differential_penalty() -> None: ...


@todo
def test_both_missing_the_deadline_is_a_double_forfeit() -> None: ...


@todo
def test_no_show_alerts_the_admins() -> None: ...


@todo
def test_availability_is_never_shown_to_anyone_else() -> None: ...


@todo
def test_availability_is_deleted_once_its_week_is_over() -> None: ...
