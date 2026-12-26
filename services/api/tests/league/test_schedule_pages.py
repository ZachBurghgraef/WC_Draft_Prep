"""M4: reading the Schedule and standings. Seam: the HTTP API."""

from datetime import UTC, date, datetime
from typing import Any

import pytest
from access_fixtures import League
from sqlalchemy import insert

from wcd_api.schedule.tables import matches, postponements, weeks


@pytest.fixture
def season(league: League) -> tuple[int, int, int]:
    """A Season of Zach and Misty with three weeks, now being week 1. Returns its id and slots."""
    zach = league.admin()
    misty, _ = league.coach("misty")
    made = league.seasons.create_season(league.league_id, "Season 1")
    league.client.put(
        f"/admin/pools/{made.pools[0].id}/order",
        json={"slot_ids": [league.admin_slot_id, misty]},
        headers=zach,
    )
    rows: list[dict[str, Any]] = [
        {"id": 1, "number": 1, "kind": "regular", "starts_on": date(2027, 1, 4)},
        {"id": 2, "number": 2, "kind": "rivalry", "starts_on": date(2027, 1, 11)},
        {"id": 3, "number": 3, "kind": "catch-up", "starts_on": date(2027, 1, 18)},
    ]
    pair = {"slot_a_id": league.admin_slot_id, "slot_b_id": misty}
    with league.engine.begin() as db:
        db.execute(insert(weeks), [{"season_id": made.id, **r} for r in rows])
        db.execute(
            insert(matches).values(
                id=1, week_id=1, **pair, result="battle", winner_slot_id=misty, margin=2
            )
        )
        db.execute(insert(matches).values(id=2, week_id=2, **pair))
        db.execute(
            insert(postponements).values(
                match_id=1, from_week_id=1, reason="agreed", at=datetime(2027, 1, 5, tzinfo=UTC)
            )
        )
    return made.id, league.admin_slot_id, misty


def get(league: League, path: str, headers: dict[str, str]) -> Any:
    r = league.client.get(path, headers=headers)
    assert r.status_code == 200, r.text
    return r.json()


def test_the_schedule_has_every_week_with_its_deadline_and_results(
    league: League, season: tuple[int, int, int]
) -> None:
    season_id, _, misty = season
    first, second, third = get(league, f"/seasons/{season_id}/schedule", league.admin())
    assert [w["current"] for w in (first, second, third)] == [True, False, False]
    # It starts on a Monday, so Thursday 11:59 PM Eastern, the default Weekly Deadline.
    assert datetime.fromisoformat(first["deadline"]) == datetime(2027, 1, 8, 4, 59, tzinfo=UTC)
    assert datetime.fromisoformat(first["ends_at"]) == datetime(2027, 1, 11, 5, tzinfo=UTC)
    assert first["matches"][0]["result"] == {
        "result": "battle",
        "winner_slot_id": misty,
        "margin": 2,
    }
    assert first["matches"][0]["postponements"] == 1
    assert second["matches"][0]["result"] is None
    assert second["matches"][0]["postponements"] == 0
    assert third["matches"] == []


def test_a_rivalry_week_is_hidden_from_coaches_until_it_begins(
    league: League, season: tuple[int, int, int]
) -> None:
    path = f"/seasons/{season[0]}/schedule"
    misty = league.session("misty")
    week = get(league, path, misty)[1]
    assert (week["hidden"], week["matches"]) == (True, [])
    week = get(league, path, league.admin())[1]
    assert (week["hidden"], len(week["matches"])) == (True, 1)

    # It begins at midnight in the League's time zone, not in UTC.
    league.clock.now = datetime(2027, 1, 11, 4, 59, tzinfo=UTC)
    assert get(league, path, misty)[1]["hidden"]
    league.clock.now = datetime(2027, 1, 11, 5, 0, tzinfo=UTC)
    week = get(league, path, misty)[1]
    assert (week["hidden"], len(week["matches"]), week["current"]) == (False, 1, True)


def test_standings_come_from_the_results(league: League, season: tuple[int, int, int]) -> None:
    season_id, zach, misty = season
    [pool] = get(league, f"/seasons/{season_id}/standings", league.session("misty"))
    assert pool["pool_name"] == "Pool A"
    assert [(r["slot_id"], r["name"], r["rank"], r["wins"], r["losses"]) for r in pool["rows"]] == [
        (misty, "misty", 1, 1, 0),
        (zach, "zach", 2, 0, 1),
    ]
    assert [r["differential"] for r in pool["rows"]] == [2, -2]


@pytest.mark.parametrize("page", ["schedule", "standings"])
def test_only_the_league_can_read_them(
    league: League, season: tuple[int, int, int], page: str
) -> None:
    path = f"/seasons/{season[0]}/{page}"
    assert league.client.get(path).status_code == 401
    _, other = league.store.create_league("Another League")
    stranger = league.session("gary", league.store.create_invite(other).token)
    assert league.client.get(path, headers=stranger).status_code == 404
