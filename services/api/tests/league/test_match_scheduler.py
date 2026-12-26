"""M4: agreeing when a Match is played, and postponing it. Seams: the HTTP API, and the check that
runs every minute."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from match_fixtures import SERVER, add_match, tell, the_match
from room_fixtures import Room, configure
from sqlalchemy import insert, select, update

from wcd_api.schedule.rules import Pairing, PlayAt, Postpone, TimeRange, settle_time
from wcd_api.schedule.store import ScheduleStore
from wcd_api.schedule.tables import arrivals, match_offers, matches, postponements

SATURDAY = "2027-01-09T19:00:00Z"
AFTER_THE_DEADLINE = datetime(2027, 1, 11, 5, tzinfo=UTC)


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


# --- Availability -------------------------------------------------------------------------------

MONDAY = datetime(2027, 1, 4, 12, tzinfo=UTC)
DEADLINE = datetime(2027, 1, 8, 4, 59, tzinfo=UTC)  # Thursday 11:59 PM Eastern
JUST_AFTER = DEADLINE + timedelta(seconds=30)


def free(room: Room, by: str, *hours: tuple[str, str], week: int = 1) -> str:
    """Say when `by` is free, such as ("09T19", "09T22") in January, UTC."""
    times = [{"start": f"2027-01-{a}:00:00Z", "end": f"2027-01-{b}:00:00Z"} for a, b in hours]
    path = f"/seasons/{room.season_id}/weeks/{week}/availability"
    r = room.league.client.put(path, json={"times": times}, headers=getattr(room, by))
    return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])


def entered(room: Room, by: str, week: int = 1) -> Any:
    path = f"/seasons/{room.season_id}/weeks/{week}/availability"
    return room.league.client.get(path, headers=getattr(room, by)).json()


def check_deadlines(room: Room, *at: datetime) -> None:
    """The check as it runs at each of these times."""
    store = ScheduleStore(room.league.engine, clock=room.league.clock)
    for now in at:
        room.league.clock.now = now
        store.settle_deadlines(room.league.seasons.season)


def test_a_coach_can_say_and_change_when_they_are_free(playing: Room) -> None:
    assert entered(playing, "misty") is None
    assert (
        free(playing, "misty", ("09T20", "09T22"), ("09T19", "09T20"), ("10T01", "10T02")) == "ok"
    )
    assert entered(playing, "misty") == {
        "times": [
            {"start": "2027-01-09T19:00:00Z", "end": "2027-01-09T22:00:00Z"},
            {"start": "2027-01-10T01:00:00Z", "end": "2027-01-10T02:00:00Z"},
        ]
    }
    assert free(playing, "misty") == "ok"
    assert entered(playing, "misty") == {"times": []}  # said so, unlike null


def test_only_times_left_in_the_week_after_its_deadline_count(playing: Room) -> None:
    assert free(playing, "misty", ("07T19", "07T22")) == "outside-week"
    assert free(playing, "misty", ("11T04", "11T06")) == "outside-week"
    assert free(playing, "misty", ("08T05", "11T05")) == "ok"
    assert free(playing, "misty", week=9) == "unknown-week"
    playing.league.clock.now = JUST_AFTER
    assert free(playing, "misty") == "deadline-passed"


def test_availability_is_never_shown_to_anyone_else(playing: Room) -> None:
    free(playing, "misty", ("09T19", "09T22"))
    assert entered(playing, "zach") is None  # her opponent, and an Admin
    seen = playing.league.client.get(f"/seasons/{playing.season_id}/schedule", headers=playing.zach)
    assert "2027-01-09T19" not in seen.text


def test_overlapping_availability_agrees_a_time(playing: Room) -> None:
    free(playing, "zach", ("08T18", "08T20"), ("09T18", "09T23"))
    free(playing, "misty", ("09T20", "10T02"))
    check_deadlines(playing, MONDAY, DEADLINE - timedelta(minutes=1))
    assert the_match(playing)["plays_at"] is None
    check_deadlines(playing, JUST_AFTER)
    assert the_match(playing)["plays_at"] == "2027-01-09T20:00:00Z"


def test_a_time_suggested_before_the_deadline_counts_as_free(playing: Room) -> None:
    time(playing, "zach")
    free(playing, "misty", ("09T15", "09T22"))
    check_deadlines(playing, MONDAY, JUST_AFTER)
    match = the_match(playing)
    assert (match["plays_at"], match["offer"]) == (SATURDAY, None)


def test_an_agreed_time_is_left_alone(playing: Room) -> None:
    time(playing, "zach")
    time(playing, "misty")
    check_deadlines(playing, MONDAY, JUST_AFTER)
    match = the_match(playing)
    assert (match["plays_at"], match["result"]) == (SATURDAY, None)


def test_no_overlap_postpones_automatically(two_weeks: Room) -> None:
    free(two_weeks, "zach", ("09T18", "09T20"))
    free(two_weeks, "misty", ("09T20", "09T23"))
    check_deadlines(two_weeks, MONDAY, JUST_AFTER)
    moved = match_in(two_weeks, 2)
    assert moved is not None
    assert (moved["postponements"], reasons(two_weeks)) == (1, ["no-overlap"])


def test_with_no_later_week_an_admin_decides(playing: Room) -> None:
    free(playing, "zach")
    free(playing, "misty")
    check_deadlines(playing, MONDAY, JUST_AFTER)
    match = the_match(playing)
    assert (match["result"], match["postponements"], match["may_forfeit"]) == (None, 0, True)


def test_missing_the_deadline_is_a_forfeit_with_differential_penalty(playing: Room) -> None:
    free(playing, "misty")
    check_deadlines(playing, MONDAY, JUST_AFTER)
    assert the_match(playing)["result"] == {
        "result": "forfeit",
        "winner_slot_id": playing.misty_slot,
        "margin": 3,
    }


def test_both_missing_the_deadline_is_a_double_forfeit(playing: Room) -> None:
    postpone(playing, "misty")  # refused: there's no later week, and it isn't Availability
    check_deadlines(playing, MONDAY, JUST_AFTER)
    assert the_match(playing)["result"] == {
        "result": "double-forfeit",
        "winner_slot_id": None,
        "margin": 3,
    }


def test_a_cleared_forfeit_is_not_entered_again(playing: Room) -> None:
    check_deadlines(playing, MONDAY, JUST_AFTER)
    path = f"/admin/seasons/{playing.season_id}/matches/1/result"
    assert playing.league.client.delete(path, headers=playing.zach).status_code == 204
    check_deadlines(playing, JUST_AFTER + timedelta(minutes=1))
    assert the_match(playing)["result"] is None


def test_a_deadline_moved_into_the_past_forfeits_nobody(playing: Room) -> None:
    check_deadlines(playing, MONDAY, datetime(2027, 1, 7, tzinfo=UTC))
    assert configure(playing.league, playing.season_id, deadline_day=1) == 204
    check_deadlines(playing, datetime(2027, 1, 7, 1, tzinfo=UTC))
    assert the_match(playing)["result"] is None


@pytest.mark.parametrize(
    "checks",
    [
        (JUST_AFTER,),  # the first check ever, such as on a Season from before there was one
        (MONDAY, datetime(2027, 1, 12, tzinfo=UTC)),  # the server was off until the week was over
    ],
)
def test_a_deadline_the_site_did_not_see_pass_is_left_to_an_admin(
    playing: Room, checks: tuple[datetime, ...]
) -> None:
    check_deadlines(playing, *checks)
    assert the_match(playing)["result"] is None


def test_a_deadline_at_the_very_end_of_the_week_settles_nothing(playing: Room) -> None:
    assert configure(playing.league, playing.season_id, deadline_day=6) == 204
    check_deadlines(playing, MONDAY, datetime(2027, 1, 11, 4, 59, 30, tzinfo=UTC))
    assert the_match(playing)["result"] is None


def test_availability_is_deleted_once_its_week_is_over(playing: Room) -> None:
    free(playing, "misty")
    check_deadlines(playing, MONDAY, datetime(2027, 1, 11, 4, tzinfo=UTC))
    assert entered(playing, "misty") == {"times": []}
    check_deadlines(playing, datetime(2027, 1, 11, 5, tzinfo=UTC))
    assert entered(playing, "misty") is None


def test_moving_a_week_forgets_what_was_entered_for_its_old_days(playing: Room) -> None:
    pair = {"match_id": 1, "slot_a_id": playing.zach_slot, "slot_b_id": playing.misty_slot}
    for starts_on, expected in (("2027-01-04", {"times": []}), ("2027-01-05", None)):
        free(playing, "misty")
        week = {"kind": "regular", "starts_on": starts_on, "matches": [pair]}
        r = playing.league.client.put(
            f"/admin/seasons/{playing.season_id}/schedule",
            json={"weeks": [week]},
            headers=playing.zach,
        )
        assert r.status_code == 204
        assert entered(playing, "misty") == expected


# --- Finding the time ---------------------------------------------------------------------------


def hours(start: int, end: int) -> TimeRange:
    """Hours after the deadline."""
    return TimeRange(JUST_AFTER + timedelta(hours=start), JUST_AFTER + timedelta(hours=end))


@pytest.mark.parametrize(
    ("a", "b", "busy", "expected"),
    [
        ([(1, 30)], [(0, 40)], [], 12),  # not in the middle of the night it was settled
        ([(-5, 3)], [(-9, 2)], [], 0),  # never a time that has passed
        ([(1, 3)], [(2, 9)], [], 2),  # unless there's nothing else
        ([(20, 25)], [(20, 25)], [20], 21),  # one of them plays someone else then
        ([(20, 21)], [(20, 25)], [20], None),
        ([(14, 16), (30, 32)], [(16, 18), (31, 40)], [], 31),
        ([(20, 22)], [(22, 24)], [], None),
        ([], [(20, 25)], [], None),
    ],
)
def test_the_first_hour_both_are_free(
    a: list[tuple[int, int]], b: list[tuple[int, int]], busy: list[int], expected: int | None
) -> None:
    found = settle_time(
        Pairing(1, 2),
        [hours(*t) for t in a],
        [hours(*t) for t in b],
        now=JUST_AFTER,
        busy=[hours(h, h).start for h in busy],
    )
    assert found == (Postpone() if expected is None else PlayAt(hours(expected, expected).start))


# --- No-shows and other alerts ------------------------------------------------------------------

KICKOFF = datetime.fromisoformat(SATURDAY)
NAMES = {"zach": "zachattack", "misty": "mistyw"}


def arrive(room: Room, by: str, at: datetime = KICKOFF) -> None:
    """Log in to the Battle Server."""
    room.league.clock.now = at
    r = room.league.client.get(f"/battle-server/admission/{NAMES[by]}", headers=SERVER)
    assert r.json()["admitted"] is True


def alerts(room: Room) -> list[tuple[str, list[int]]]:
    r = room.league.client.get(
        f"/admin/seasons/{room.season_id}/match-alerts", headers=room.league.admin()
    )
    return [(a["kind"], a["slot_ids"]) for a in r.json()]


def miss_the_window(room: Room) -> None:
    room.league.clock.now = KICKOFF + timedelta(hours=5, minutes=1)
    check_windows(room)


@pytest.fixture
def agreed(two_weeks: Room) -> Room:
    time(two_weeks, "zach")
    time(two_weeks, "misty")
    return two_weeks


def test_no_show_alerts_the_admins(agreed: Room) -> None:
    arrive(agreed, "zach")
    assert alerts(agreed) == []
    miss_the_window(agreed)
    assert match_in(agreed, 2) is not None
    assert alerts(agreed) == [("no-show", [agreed.misty_slot])]
    path = f"/admin/seasons/{agreed.season_id}/match-alerts"
    assert agreed.league.client.get(path, headers=agreed.misty).status_code == 403


def test_two_no_shows_are_one_alert_until_the_match_is_decided(agreed: Room) -> None:
    miss_the_window(agreed)
    assert alerts(agreed) == [("no-show", [agreed.misty_slot, agreed.zach_slot])]
    assert tell(agreed)[0] == 201
    assert alerts(agreed) == []


def test_giving_notice_is_no_no_show(agreed: Room) -> None:
    assert ask(agreed, "misty", "POST", "late") == "ok"
    assert ask(agreed, "misty", "POST", "late") == "ok"  # twice does no harm
    for by in ("zach", "misty"):
        match = match_in(agreed, 1, by)
        assert match is not None
        assert match["late"] == [agreed.misty_slot]
    arrive(agreed, "zach")
    miss_the_window(agreed)
    assert alerts(agreed) == []
    moved = match_in(agreed, 2)
    assert moved is not None
    assert moved["late"] == []  # it was about the old time


def test_other_coaches_do_not_see_who_is_late(agreed: Room) -> None:
    _, brock = agreed.league.coach("brock")
    ask(agreed, "misty", "POST", "late")
    r = agreed.league.client.get(f"/seasons/{agreed.season_id}/schedule", headers=brock)
    assert r.json()[0]["matches"][0]["late"] == []


def test_only_a_match_with_a_time_can_be_late(playing: Room) -> None:
    assert ask(playing, "misty", "POST", "late") == "no-time"
    _, playing.zach = playing.league.coach("brock")
    assert ask(playing, "zach", "POST", "late") == "not-your-match"


@pytest.mark.parametrize(("hours_off", "came"), [(-6, False), (-5, True), (5, True)])
def test_only_a_login_in_the_match_window_counts(agreed: Room, hours_off: int, came: bool) -> None:
    arrive(agreed, "zach")
    arrive(agreed, "misty", KICKOFF + timedelta(hours=hours_off))
    miss_the_window(agreed)
    assert (alerts(agreed) == []) is came


def test_bringing_a_team_counts_as_arriving(agreed: Room) -> None:
    arrive(agreed, "zach")
    r = agreed.league.client.post(
        "/battle-server/team-check", json={"name": "Misty W", "team": []}, headers=SERVER
    )
    assert r.status_code == 200
    miss_the_window(agreed)
    assert alerts(agreed) == []


def test_logins_for_no_match_are_not_kept(playing: Room) -> None:
    arrive(playing, "misty")
    with playing.league.engine.connect() as db:
        assert db.execute(select(arrivals)).all() == []


def test_a_match_postponed_too_often_or_never_played_needs_a_decision(playing: Room) -> None:
    both = [playing.misty_slot, playing.zach_slot]
    with playing.league.engine.begin() as db:
        for _ in range(3):
            db.execute(
                insert(postponements).values(
                    match_id=1, from_week_id=1, reason="agreed", at=playing.league.clock.now
                )
            )
    assert alerts(playing) == [("may-force-forfeit", both)]
    playing.league.clock.now = datetime(2027, 1, 11, 5, tzinfo=UTC)  # the last week is over
    assert alerts(playing) == [("unplayed-after-catch-up", both)]
    assert ask(playing, "zach", "PUT", "result", admin=True, result="double-forfeit") == "ok"
    assert alerts(playing) == []


def test_a_missed_match_in_the_last_week_is_noted_once(playing: Room) -> None:
    time(playing, "zach")
    time(playing, "misty")
    miss_the_window(playing)
    check_windows(playing)
    assert alerts(playing) == [("no-show", [playing.misty_slot, playing.zach_slot])]
