"""A new Season can start while the last one still has Matches to play (ADR 0016). Seam: the HTTP
API, as the Battle Server and the site use it."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from match_fixtures import SERVER, add_match, press, start, tell, the_match
from room_fixtures import Room
from sqlalchemy import select, update

from wcd_api.schedule.store import ScheduleStore
from wcd_api.schedule.tables import arrivals, matches, no_shows

OLD_TEAMS = {"p1": ["Star", "Mon 3"], "p2": ["Mon 1", "Mon 2"]}  # Zach's and Misty's
NEW_TEAMS = {"p1": ["Mon 1", "Mon 2"], "p2": ["Star", "Mon 3"]}


def start_season(old: Room, name: str) -> Room:
    """The same two Coaches in a new Season, not drafted yet."""
    client = old.league.client
    season = client.post(
        f"/admin/leagues/{old.league.league_id}/seasons", json={"name": name}, headers=old.zach
    ).json()
    pool = season["pools"][0]["id"]
    r = client.put(
        f"/admin/pools/{pool}/order",
        json={"slot_ids": [old.misty_slot, old.zach_slot]},
        headers=old.zach,
    )
    assert r.status_code == 200, r.text
    return Room(old.league, season["id"], pool, old.zach, old.misty, old.zach_slot, old.misty_slot)


def draft(
    new: Room, misty: tuple[str, str] = ("star", "mon3"), zach: tuple[str, str] = ("mon1", "mon2")
) -> None:
    """Each Coach takes what the other had last Season, if nothing else is said."""
    assert new.admin("start") == "ok"
    for headers, species in (
        (new.misty, misty[0]),
        (new.zach, zach[0]),
        (new.zach, zach[1]),
        (new.misty, misty[1]),
    ):
        assert new.pick(headers, species) == "ok"


@pytest.fixture
def new(playing: Room) -> Room:
    """Season 2 has drafted and has a Match, with id 2 in its week 2. Season 1's is still open."""
    room = start_season(playing, "Season 2")
    draft(room)
    add_match(room, 2, starts=date(2027, 1, 11))
    return room


def check(room: Room, *species: str) -> dict[str, Any]:
    r = room.league.client.post(
        "/battle-server/team-check",
        json={"name": "Misty W", "team": [{"species": s} for s in species]},
        headers=SERVER,
    )
    body: dict[str, Any] = r.json()
    return body


def next_match(room: Room, teams: dict[str, list[str]] | None = None) -> int | str:
    """The Match's id, or the refusal's code."""
    r = start(room, teams=teams)
    body = r.json()
    return int(body["match_id"]) if r.status_code == 200 else str(body["detail"]["code"])


def test_a_new_season_does_not_stop_a_match_left_in_the_old_one(playing: Room) -> None:
    new = start_season(playing, "Season 2")  # nobody has drafted in it
    press(playing, 1)
    assert check(playing, *OLD_TEAMS["p2"]) == {"problems": [], "may_tera": []}
    assert next_match(playing) == 1
    assert tell(playing)[0] == 201
    assert the_match(playing)["result"]["winner_slot_id"] == playing.zach_slot

    # That pass is used up, and Season 2 has nobody's Roster yet.
    assert next_match(new) == "no-pass"
    add_match(new, 2, starts=date(2027, 1, 11))
    press(new, 2)
    assert check(new, *OLD_TEAMS["p2"])["problems"] == ["Your pool's draft isn't finished."]


def test_every_match_needs_both_coaches_to_press_play(playing: Room) -> None:
    how = (
        'press "Play this match" on the match\'s page on the league site first, '
        "then challenge again."
    )
    assert check(playing, *OLD_TEAMS["p2"])["problems"] == [f"To play a league match, {how}"]
    press(playing, 1, "misty")
    assert check(playing, *OLD_TEAMS["p2"])["problems"] == []
    assert start(playing).json()["detail"] == {
        "code": "no-pass",
        "message": f"Zach Attack has to {how}",
    }
    press(playing, 1, "zach")
    assert next_match(playing) == 1


def test_the_same_teams_two_seasons_in_a_row(playing: Room) -> None:
    """Zach, 2026-12-30: Coaches like the same Pokémon, so only a Match Pass tells them apart."""
    new = start_season(playing, "Season 2")
    draft(new, misty=("mon1", "mon2"), zach=("star", "mon3"))
    add_match(new, 2, starts=date(2027, 1, 11))
    press(new, 2)
    found = start(new).json()
    assert (found["match_id"], found["season_name"], found["week_number"]) == (2, "Season 2", 2)

    # They press the other one while the Battle is on. It's still for the one it started as.
    press(playing, 1)
    status, body = tell(new, match_id=2)
    assert status == 201, body
    assert the_match(new, 2)["battle_id"] == body["battle_id"]
    assert the_match(playing)["result"] is None
    assert next_match(playing) == 1


def test_both_coaches_have_to_choose_the_same_match(playing: Room, new: Room) -> None:
    press(playing, 1, "zach")
    assert next_match(new) == "no-pass"
    press(new, 2, "misty")
    assert next_match(new) == "different-matches"
    press(playing, 1, "misty")
    assert next_match(new) == 1


def test_a_team_has_to_be_from_the_matchs_season(playing: Room, new: Room) -> None:
    for room, captain in ((playing, "mon2"), (new, "star")):
        r = room.league.client.put(
            f"/pools/{room.pool}/tera-captains", json={"species_ids": [captain]}, headers=room.misty
        )
        assert r.status_code == 204, r.text
    press(new, 2)
    found = start(new, teams=NEW_TEAMS).json()
    assert found["p2"] == {"problems": [], "may_tera": [0]}
    found = start(new, teams={"p1": NEW_TEAMS["p1"], "p2": OLD_TEAMS["p2"]}).json()
    assert found["p1"]["problems"] == []
    assert found["p2"]["problems"] == [
        "Mon 1 isn't on your roster.",
        "Mon 2 isn't on your roster.",
    ]
    press(playing, 1)
    assert start(new, teams=OLD_TEAMS).json()["p2"] == {"problems": [], "may_tera": [1]}


def test_a_pass_is_only_for_a_match_of_yours_still_to_play(playing: Room, new: Room) -> None:
    def ask(room: Room, match_id: int, headers: dict[str, str]) -> str:
        path = f"/seasons/{room.season_id}/matches/{match_id}/pass"
        return str(room.league.client.put(path, headers=headers).json()["detail"]["code"])

    _, brock = playing.league.coach("brock")
    assert ask(new, 2, brock) == "not-your-match"
    assert ask(new, 1, new.misty) == "unknown-match"  # it's Season 1's
    tell(playing, match_id=1)
    assert ask(playing, 1, playing.misty) == "already-decided"


def test_a_battle_is_only_for_a_match_between_its_players(playing: Room, new: Room) -> None:
    brock, _ = playing.league.coach("brock")
    with playing.league.engine.begin() as db:
        db.execute(update(matches).where(matches.c.id == 1).values(slot_b_id=brock))
    for match_id, code in ((1, "not-your-match"), (9, "unknown-match")):
        assert tell(new, match_id=match_id)[1]["detail"]["code"] == code


def test_logging_in_counts_for_the_old_seasons_match(playing: Room, new: Room) -> None:
    now = playing.league.clock()
    with playing.league.engine.begin() as db:
        db.execute(update(matches).where(matches.c.id == 1).values(plays_at=now))
    check(new, *OLD_TEAMS["p2"])
    with playing.league.engine.connect() as db:
        assert db.scalars(select(arrivals.c.match_id)).all() == [1]
    playing.league.clock.advance(timedelta(hours=6))
    ScheduleStore(playing.league.engine, clock=playing.league.clock).postpone_missed(
        playing.league.seasons.season
    )
    with playing.league.engine.connect() as db:
        assert db.scalars(select(no_shows.c.slot_id)).all() == [playing.zach_slot]


def test_the_site_never_picks_a_time_taken_by_another_season(playing: Room, new: Room) -> None:
    """Both say they're free at 19:00 and 20:00, and Season 1's Match is at 19:00."""
    taken = datetime(2027, 1, 16, 19, tzinfo=UTC)
    with playing.league.engine.begin() as db:
        db.execute(update(matches).where(matches.c.id == 1).values(plays_at=taken))
    store = ScheduleStore(playing.league.engine, clock=playing.league.clock)
    store.settle_deadlines(playing.league.seasons.season)
    for headers in (new.zach, new.misty):
        r = new.league.client.put(
            f"/seasons/{new.season_id}/weeks/2/availability",
            json={"times": [{"start": "2027-01-16T19:00:00Z", "end": "2027-01-16T21:00:00Z"}]},
            headers=headers,
        )
        assert r.status_code == 204, r.text
    playing.league.clock.now = datetime(2027, 1, 15, 5, tzinfo=UTC)
    store.settle_deadlines(playing.league.seasons.season)
    assert the_match(new, 2)["plays_at"] == "2027-01-16T20:00:00Z"


def test_lists_older_seasons_that_have_matches_left(playing: Room, league: Any) -> None:
    path = f"/leagues/{playing.league.league_id}/unfinished-seasons"

    def names() -> list[str]:
        r = playing.league.client.get(path, headers=playing.misty)
        assert r.status_code == 200, r.text
        return [s["name"] for s in r.json()]

    assert names() == []  # it's the current one
    new = start_season(playing, "Season 2")
    assert names() == ["Season 1"]
    add_match(new, 2, starts=date(2027, 1, 11))
    assert names() == ["Season 1"]
    tell(playing)
    assert names() == []

    _, slot = league.store.create_league("Another League")
    gary = league.session("gary", league.store.create_invite(slot).token)
    assert league.client.get(path, headers=gary).status_code == 404
