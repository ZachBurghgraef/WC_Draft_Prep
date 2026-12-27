"""A new Season can start while the last one still has Matches to play (ADR 0016). Seam: the HTTP
API, as the Battle Server and the site use it."""

from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from match_fixtures import SERVER, SPECTATOR_VIEW, add_match, report, tell, the_match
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


def draft(new: Room) -> None:
    """Each Coach takes what the other had last Season."""
    assert new.admin("start") == "ok"
    for headers, species in (
        (new.misty, "star"),
        (new.zach, "mon1"),
        (new.zach, "mon2"),
        (new.misty, "mon3"),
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
    params: dict[str, Any] = {"p1": "Zach Attack", "p2": "Misty W"}
    for side, team in (teams or {}).items():
        params[f"{side}_team"] = team
    r = room.league.client.get("/battle-server/match", params=params, headers=SERVER)
    body = r.json()
    return int(body["match_id"]) if r.status_code == 200 else str(body["detail"]["code"])


def battle_with_new_teams() -> dict[str, Any]:
    """The usual Battle, with each player's Pokémon the other's."""
    log = SPECTATOR_VIEW
    for a, b in (("Star", "Mon 1"), ("Mon 3", "Mon 2")):
        log = log.replace(a, "\0").replace(b, a).replace("\0", b)
    teams = report()["teams"]
    return {
        "room_id": "battle-new",
        "spectator_view": log,
        "teams": {"p1": teams["p2"], "p2": teams["p1"]},
    }


def test_a_new_season_does_not_stop_a_match_left_in_the_old_one(playing: Room) -> None:
    new = start_season(playing, "Season 2")  # nobody has drafted in it
    assert check(playing, *OLD_TEAMS["p2"]) == {"problems": [], "may_tera": []}
    assert next_match(playing) == 1
    assert tell(playing)[0] == 201
    assert the_match(playing)["result"]["winner_slot_id"] == playing.zach_slot

    # With nothing left in Season 1, only Season 2 counts.
    assert check(new, *OLD_TEAMS["p2"])["problems"] == ["Your pool's draft isn't finished."]
    assert next_match(new) == "not-a-match"


def test_a_team_may_be_from_either_season(new: Room) -> None:
    assert check(new, *OLD_TEAMS["p2"])["problems"] == []
    assert check(new, *NEW_TEAMS["p2"])["problems"] == []
    assert check(new, "Star", "Mon 3", "Mon 9")["problems"] == [
        "Mon 9 isn't on your roster.",
        "This is compared with your Season 2 roster, the closest one.",
    ]


def test_tera_captains_are_those_of_the_teams_season(playing: Room, new: Room) -> None:
    for room, captain in ((playing, "mon2"), (new, "star")):
        r = room.league.client.put(
            f"/pools/{room.pool}/tera-captains", json={"species_ids": [captain]}, headers=room.misty
        )
        assert r.status_code == 204, r.text
    assert check(new, *OLD_TEAMS["p2"])["may_tera"] == [1]
    assert check(new, *NEW_TEAMS["p2"])["may_tera"] == [0]


def test_the_teams_say_which_seasons_match_it_is(playing: Room, new: Room) -> None:
    assert next_match(new, OLD_TEAMS) == 1
    assert next_match(new, NEW_TEAMS) == 2
    assert next_match(new) == 1  # the older one, if nobody says

    status, body = tell(new, **battle_with_new_teams())
    assert status == 201, body
    assert the_match(new, 2)["battle_id"] == body["battle_id"]
    assert the_match(playing)["result"] is None

    assert tell(playing)[0] == 201
    assert the_match(playing)["result"] is not None


def test_teams_from_two_seasons_decide_nothing(playing: Room, new: Room) -> None:
    mixed = {"p1": OLD_TEAMS["p1"], "p2": NEW_TEAMS["p2"]}
    assert next_match(new, mixed) == "wrong-season"
    teams = report()["teams"]
    status, body = tell(new, teams={"p1": teams["p1"], "p2": teams["p1"]})
    assert (status, body["detail"]["code"]) == (409, "wrong-season")
    assert the_match(playing)["result"] is None
    assert the_match(new, 2)["result"] is None


def test_an_old_team_cannot_play_a_match_only_the_new_season_has(playing: Room, new: Room) -> None:
    """Misty still has a Season 1 Match, but not against Zach."""
    brock, _ = playing.league.coach("brock")
    with playing.league.engine.begin() as db:
        db.execute(update(matches).where(matches.c.id == 1).values(slot_b_id=brock))
    assert next_match(new, NEW_TEAMS) == 2
    assert check(new, *OLD_TEAMS["p2"])["problems"] == []  # it could be for Brock
    assert next_match(new, {"p1": NEW_TEAMS["p1"], "p2": OLD_TEAMS["p2"]}) == "wrong-season"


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
