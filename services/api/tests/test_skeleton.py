"""The planned back end, before it's built: every route already refuses the wrong people, and tells
the right ones it isn't built yet. Seam: the HTTP API.

When you build a route, take it out of `PLANNED`. `test_every_unbuilt_route_is_listed` keeps the
list honest both ways.
"""

from __future__ import annotations

import inspect
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime
from typing import Any

import pytest
from access_fixtures import BATTLE_SERVER_KEY, League
from fastapi.routing import APIRoute
from sqlalchemy import insert, select

import wcd_api.battles.tables  # noqa: F401 - declares its tables, which nothing else uses yet
from wcd_api import home
from wcd_api.battles import parse
from wcd_api.battles.routes import router as battles_router
from wcd_api.db import metadata
from wcd_api.not_built import NotBuiltYet
from wcd_api.prep import sparring
from wcd_api.prep.routes import router as prep_router
from wcd_api.prep.tables import prep_notes, prep_sets
from wcd_api.recommender import score
from wcd_api.recommender.routes import router as recommender_router
from wcd_api.schedule import rules
from wcd_api.schedule.routes import router as schedule_router
from wcd_api.schedule.tables import availabilities, late_notices, matches, weeks

AT = "2027-01-10T18:00:00Z"
WEEK = {"starts_on": "2027-01-11", "matches": [{"slot_a_id": 1, "slot_b_id": 2}]}
BATTLE = {
    "room_id": "battle-gen9wcdraft-1",
    "format_id": "gen9wcdraft",
    "p1": "misty",
    "p2": "brock",
    "winner": "p1",
    "p1_left": 2,
    "p2_left": 0,
    "started_at": AT,
    "ended_at": "2027-01-10T18:30:00Z",
    "spectator_view": "|win|misty",
    "full_log": "|win|misty",
    "input_log": ">start {}",
}


@dataclass(frozen=True)
class Planned:
    method: str
    path: str
    milestone: str
    body: Any = None

    @property
    def for_admins(self) -> bool:
        return self.path.startswith("/admin/")

    @property
    def for_battle_server(self) -> bool:
        return self.path.startswith("/battle-server/")


S, L = "/seasons/{season_id}", "/leagues/{league_id}"
MATCH, PREP = S + "/matches/{match_id}", S + "/prep/{opponent_slot_id}"
PLANNED = [
    Planned("GET", S + "/schedule", "M4"),
    Planned("GET", S + "/standings", "M4"),
    Planned("GET", S + "/weeks/{number}/availability", "M4"),
    Planned("PUT", S + "/weeks/{number}/availability", "M4", {"times": []}),
    Planned("PUT", MATCH + "/time", "M4", {"plays_at": AT}),
    Planned("POST", MATCH + "/postpone", "M4"),
    Planned("POST", MATCH + "/late", "M4"),
    Planned("GET", "/admin" + S + "/round-robin", "M4"),
    Planned("PUT", "/admin" + S + "/schedule", "M4", {"weeks": [WEEK]}),
    Planned("GET", "/admin" + S + "/match-alerts", "M4"),
    Planned("PUT", "/admin" + MATCH + "/result", "M4", {"result": "forfeit", "winner_slot_id": 1}),
    Planned("GET", "/battle-server/roster/{name}", "M3"),
    Planned("POST", "/battle-server/battles", "M3", BATTLE),
    Planned("GET", L + "/battles", "M6"),
    Planned("POST", L + "/battles/import", "M6", {"replay_id": "gen9draft-1234567"}),
    Planned("GET", L + "/battles/{battle_id}", "M6"),
    Planned("GET", L + "/battles/{battle_id}/stats", "M6"),
    Planned("GET", S + "/pokemon-stats", "M6"),
    Planned("GET", PREP, "M5"),
    Planned("PUT", PREP + "/sets/{species_id}", "M5", {"moves": ["Knock Off"]}),
    Planned("DELETE", PREP + "/sets/{species_id}", "M5"),
    Planned("PUT", PREP + "/note", "M5", {"text": "Lead with Garchomp"}),
    Planned("POST", S + "/sparring", "M8", {}),
    Planned("GET", S + "/recommended-pick", "M7"),
    Planned("GET", L + "/events", "Home"),
    Planned("GET", L + "/history", "History"),
    Planned("POST", "/admin" + L + "/events", "Home", {"title": "Draft night", "at": AT}),
    Planned("DELETE", "/admin" + L + "/events/{event_id}", "Home"),
]
FOR_COACHES = [r for r in PLANNED if not r.for_battle_server]


def name_of(route: Planned) -> str:
    return f"{route.method} {route.path}"


def ask(
    league: League, route: Planned, headers: dict[str, str], *, season_id: int = 1
) -> tuple[int, Any]:
    path = route.path.format(
        season_id=season_id,
        league_id=league.league_id,
        number=1,
        match_id=1,
        battle_id=1,
        event_id=1,
        opponent_slot_id=2,
        species_id="garchomp",
        name="misty",
    )
    r = league.client.request(route.method, path, json=route.body, headers=headers)
    return r.status_code, r.json().get("detail")


@pytest.fixture
def season(league: League) -> int:
    league.admin()
    return league.seasons.create_season(league.league_id, "Season 1").id


def test_every_unbuilt_route_is_listed() -> None:
    unbuilt = {
        f"{method} {route.path}"
        for router in (
            schedule_router,
            battles_router,
            prep_router,
            recommender_router,
            home.router,
        )
        for route in router.routes
        if isinstance(route, APIRoute) and "NotBuiltYet" in inspect.getsource(route.endpoint)
        for method in route.methods or ()
    }
    assert unbuilt == {name_of(r) for r in PLANNED}


@pytest.mark.parametrize("route", FOR_COACHES, ids=name_of)
def test_tells_the_right_people_it_is_not_built_yet(
    league: League, season: int, route: Planned
) -> None:
    headers = league.admin() if route.for_admins else league.coach("misty")[1]
    status, detail = ask(league, route, headers, season_id=season)
    assert (status, detail["code"], detail["milestone"]) == (501, "not-built-yet", route.milestone)


@pytest.mark.parametrize("route", FOR_COACHES, ids=name_of)
def test_refuses_everyone_else(league: League, season: int, route: Planned) -> None:
    assert ask(league, route, {}, season_id=season)[0] == 401

    _, other_slot = league.store.create_league("Another League")
    stranger = league.session("gary", league.store.create_invite(other_slot).token)
    assert ask(league, route, stranger, season_id=season)[0] == 404

    if route.for_admins:
        coach = league.coach("misty")[1]
        assert ask(league, route, coach, season_id=season)[0] == 403


@pytest.mark.parametrize("route", [r for r in PLANNED if r.for_battle_server], ids=name_of)
def test_battle_server_routes_need_its_key(league: League, route: Planned) -> None:
    assert ask(league, route, {})[0] == 401
    assert ask(league, route, league.admin())[0] == 401
    status, detail = ask(league, route, {"X-WCD-Battle-Server-Key": BATTLE_SERVER_KEY})
    assert (status, detail["milestone"]) == (501, "M3")


def test_a_replay_is_asked_for_by_id_never_by_address(league: League) -> None:
    for bad in ("https://example.com/a-1", "../a-1", "a-1?x", "a-1\n"):
        r = league.client.post(
            f"/leagues/{league.league_id}/battles/import",
            json={"replay_id": bad},
            headers=league.admin(),
        )
        assert r.status_code == 422, bad


PAIR = rules.Pairing(1, 2)
STATE = score.DraftState(roster=(), roster_size=8, points_left=90, available={"star": 19})


@pytest.mark.parametrize(
    "call",
    [
        lambda: rules.round_robin([1, 2]),
        lambda: rules.settle_time(PAIR, [], None),
        lambda: rules.standings([1, 2], [rules.MatchResult(PAIR, "battle", 1, 3)]),
        lambda: parse.parse_log("|win|p1"),
        lambda: parse.pokemon_stats(parse.ParsedBattle((), 0, None)),
        lambda: sparring.sparring_species({"star": 19}),
        lambda: sparring.choose_move([sparring.MoveOption("tackle", 10)]),
        lambda: score.recommend([], STATE, []),
        lambda: score.backtest([], [], [score.PastRoster("2025", ("star",), 1, None)]),
    ],
)
def test_the_functions_behind_them_say_so_too(call: Callable[[], object]) -> None:
    with pytest.raises(NotBuiltYet):
        call()


# --- The new tables and ADR 0013 -------------------------------------------------------------

# Every table that points at a Coach Slot, and what happens to its rows when the Coach leaves.
GO_WITH_THE_COACH = {
    "planner_board",
    "join_request",
    "prep_set",
    "prep_note",
    "availability",
    "late_notice",
}
STAY_WITH_THE_SLOT = {
    "invite",
    "pool_slot",
    "draft_event",
    "tera_captain",
    "free_agent_trade",
    "match",
    "battle",
}


def test_every_table_about_a_coach_slot_says_what_happens_when_its_coach_leaves() -> None:
    about_slots = {
        t.name
        for t in metadata.sorted_tables
        if any(fk.column.table.name == "coach_slot" for fk in t.foreign_keys)
    }
    assert about_slots == GO_WITH_THE_COACH | STAY_WITH_THE_SLOT


def test_a_coach_who_leaves_takes_their_plans_and_free_times(league: League, season: int) -> None:
    misty, headers = league.coach("misty")
    brock, _ = league.coach("brock")
    now = datetime(2027, 1, 5, tzinfo=UTC)
    with league.engine.begin() as db:
        db.execute(
            insert(weeks).values(
                id=1, season_id=season, number=1, kind="regular", starts_on=date(2027, 1, 11)
            )
        )
        db.execute(insert(matches).values(id=1, week_id=1, slot_a_id=misty, slot_b_id=brock))
        for me, them in ((misty, brock), (brock, misty)):
            matchup = {"season_id": season, "slot_id": me, "opponent_slot_id": them}
            db.execute(
                insert(availabilities).values(week_id=1, slot_id=me, times=[], entered_at=now)
            )
            db.execute(insert(late_notices).values(match_id=1, slot_id=me, at=now))
            db.execute(insert(prep_notes).values(**matchup, text="A plan", updated_at=now))
            db.execute(
                insert(prep_sets).values(**matchup, species_id="star", set={}, updated_at=now)
            )

    assert league.client.delete("/me", headers=headers).status_code == 204

    with league.engine.connect() as db:
        for table in (availabilities, late_notices, prep_notes, prep_sets):
            assert db.execute(select(table.c.slot_id)).scalars().all() == [brock], table.name
        assert db.execute(select(matches.c.slot_a_id)).scalars().all() == [misty]


@pytest.mark.todo("M4")
def test_opening_a_slot_deletes_its_coachs_plans_even_if_they_keep_their_account() -> None: ...
