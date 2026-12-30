"""Who may use each route of the API, one row of answers for every route there is. A new route is
covered without adding it here, unless it's public, for the Battle Server, or has no League.
Seam: the HTTP API.
"""

from __future__ import annotations

from typing import Any

import pytest
from access_fixtures import League
from fastapi import FastAPI
from fastapi.testclient import TestClient

from wcd_api.main import app
from wcd_api.refusals import Refused, answer_refused

PUBLIC = {
    "GET /health",
    "POST /auth/discord",
    "POST /auth/sign-out",
    "GET /invites/{token}",
    "GET /battle-pass/{ticket}",
    "GET /battle-server/gate",  # Caddy asks this, and never forwards it from outside
}
ANY_COACH = {
    "GET /me",
    "DELETE /me",
    "POST /me/showdown-link",
    "POST /me/battle-ticket",
    "POST /me/scrimmage-stats",
    "GET /jobs/kinds",
    "POST /jobs",
    "GET /jobs/{job_id}",
    "POST /kg/sparql",
}
ROUTES = sorted(
    f"{method.upper()} {path}"
    for path, methods in app.openapi()["paths"].items()
    for method in methods
)
BATTLE_SERVER = [r for r in ROUTES if " /battle-server/" in r and r not in PUBLIC]
OF_A_LEAGUE = [r for r in ROUTES if r not in PUBLIC | ANY_COACH and r not in BATTLE_SERVER]
FOR_ADMINS = [r for r in OF_A_LEAGUE if " /admin/" in r]

MADE_UP = 999


def ask(
    league: League, route: str, headers: dict[str, str], ids: dict[str, int]
) -> tuple[int, Any]:
    """No body: who is asking is checked before what they sent."""
    method, path = route.split(" ")
    rest = {"species_id": "star", "step": "start", "name": "misty", "job_id": "1"}
    others = dict.fromkeys(
        ("board_id", "match_id", "battle_id", "event_id", "number", "opponent_slot_id"), 1
    )
    url = path.format(**{**others, **rest, **ids})
    r = league.client.request(method, url, headers=headers)
    refused = r.status_code >= 400
    return r.status_code, r.json()["detail"] if refused else None


@pytest.fixture
def ids(league: League) -> dict[str, int]:
    """A real League, Season, Pool and Coach Slot."""
    league.admin()
    season = league.seasons.create_season(league.league_id, "Season 1").id
    pool = league.seasons.add_pool(season, "Pool B").id
    return {
        "league_id": league.league_id,
        "season_id": season,
        "pool_id": pool,
        "slot_id": league.admin_slot_id,
    }


def test_every_league_route_says_which_league_it_belongs_to() -> None:
    scopes = ("{league_id}", "{season_id}", "{pool_id}", "{slot_id}")
    assert [r for r in OF_A_LEAGUE if not any(s in r for s in scopes)] == []
    assert set(ROUTES) >= PUBLIC | ANY_COACH  # neither list names a route that's gone


@pytest.mark.parametrize("route", [r for r in ROUTES if r not in PUBLIC])
def test_nobody_gets_in_without_signing_in_or_the_key(
    league: League, ids: dict[str, int], route: str
) -> None:
    assert ask(league, route, {}, ids)[0] == 401


@pytest.mark.parametrize("route", BATTLE_SERVER)
def test_a_signed_in_coach_is_not_the_battle_server(
    league: League, ids: dict[str, int], route: str
) -> None:
    assert ask(league, route, league.admin(), ids)[0] == 401


@pytest.mark.parametrize("route", OF_A_LEAGUE)
def test_another_league_looks_like_one_that_does_not_exist(
    league: League, ids: dict[str, int], route: str
) -> None:
    _, slot = league.store.create_league("Another League")  # its Admin is still an outsider here
    outsider = league.session("gary", league.store.create_invite(slot).token)
    real = ask(league, route, outsider, ids)
    assert real[0] == 404
    assert real[1]["code"].startswith("unknown-")
    assert real == ask(league, route, outsider, dict.fromkeys(ids, MADE_UP))


@pytest.mark.parametrize("route", FOR_ADMINS)
def test_a_coach_is_told_admin_routes_are_for_admins(
    league: League, ids: dict[str, int], route: str
) -> None:
    _, misty = league.coach("misty")
    status, detail = ask(league, route, misty, ids)
    assert (status, detail["code"]) == (403, "admins-only")


@pytest.mark.parametrize("route", [r for r in OF_A_LEAGUE if r not in FOR_ADMINS])
def test_a_coach_in_the_league_is_let_in(league: League, ids: dict[str, int], route: str) -> None:
    """Whatever they're told next, it isn't about who they are."""
    _, misty = league.coach("misty")
    status, detail = ask(league, route, misty, ids)
    code = detail.get("code") if isinstance(detail, dict) else None
    assert status not in (401, 403)
    assert code not in ("unknown-league", "unknown-season", "unknown-pool")


@pytest.mark.parametrize(
    ("code", "status"),
    [("unknown-match", 404), ("already-decided", 409), ("showdown-unavailable", 502)],
)
def test_a_refusal_from_anywhere_becomes_an_answer(code: str, status: int) -> None:
    class SomeNewPart(Refused): ...

    small = FastAPI()
    small.add_exception_handler(Refused, answer_refused)

    @small.get("/")
    def refuse() -> None:
        raise SomeNewPart(code, "Not now.")

    r = TestClient(small).get("/")
    assert (r.status_code, r.json()) == (status, {"detail": {"code": code, "message": "Not now."}})
