"""Signing up for a Draft: a Coach asks, an Admin approves. Seam: the HTTP API."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import pytest
from access_fixtures import League

Headers = dict[str, str]


@dataclass
class SignUp:
    """A Season whose Pool A holds only Zach (the Admin). Misty and Brock joined later."""

    league: League
    season_id: int
    pool_a: int
    pool_b: int
    zach: Headers
    misty: Headers
    misty_slot: int
    brock: Headers
    brock_slot: int

    def season(self, headers: Headers | None = None) -> dict[str, Any]:
        r = self.league.client.get(
            f"/leagues/{self.league.league_id}/season", headers=headers or self.zach
        )
        body: dict[str, Any] = r.json()
        return body

    def asking(self, headers: Headers | None = None) -> list[tuple[int, str]]:
        requests = self.season(headers)["join_requests"]
        return [(r["pool_id"], r["coach_name"]) for r in requests]

    def members(self, pool: int) -> list[int]:
        found = next(p for p in self.season()["pools"] if p["id"] == pool)
        return [s["slot_id"] for s in found["order"]]

    def send(self, method: str, path: str, headers: Headers, body: object = None) -> str:
        """ "ok" or the refusal's code."""
        r = self.league.client.request(method, path, headers=headers, json=body)
        return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])

    def ask(self, headers: Headers, pool: int) -> str:
        return self.send("PUT", f"/pools/{pool}/join-request", headers)

    def answer(self, pool: int, slot: int, answer: str, headers: Headers | None = None) -> str:
        path = f"/admin/pools/{pool}/join-requests/{slot}/{answer}"
        return self.send("POST", path, headers or self.zach)


@pytest.fixture
def signup(league: League) -> SignUp:
    zach = league.admin()
    season = league.client.post(
        f"/admin/leagues/{league.league_id}/seasons", json={"name": "Season 1"}, headers=zach
    ).json()
    pool_b = league.client.post(
        f"/admin/seasons/{season['id']}/pools", json={"name": "Pool B"}, headers=zach
    ).json()["id"]
    misty_slot, misty = league.coach("misty")
    brock_slot, brock = league.coach("brock")
    return SignUp(
        league,
        season["id"],
        season["pools"][0]["id"],
        pool_b,
        zach,
        misty,
        misty_slot,
        brock,
        brock_slot,
    )


def test_a_coach_is_in_the_pool_only_after_an_admin_approves(signup: SignUp) -> None:
    before = signup.members(signup.pool_a)
    assert signup.ask(signup.misty, signup.pool_a) == "ok"
    assert signup.members(signup.pool_a) == before
    assert signup.season(signup.misty)["my_pool_id"] is None

    assert signup.answer(signup.pool_a, signup.misty_slot, "approve") == "ok"
    assert signup.members(signup.pool_a) == [*before, signup.misty_slot]
    assert signup.season(signup.misty)["my_pool_id"] == signup.pool_a
    assert signup.asking() == []


def test_only_an_admin_can_answer(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    for answer in ("approve", "decline"):
        assert (
            signup.answer(signup.pool_a, signup.misty_slot, answer, signup.misty) == "admins-only"
        )
    assert signup.misty_slot not in signup.members(signup.pool_a)
    assert len(signup.asking()) == 1


def test_coaches_see_their_own_request_and_admins_see_all(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    signup.ask(signup.brock, signup.pool_b)
    assert [pool for pool, _ in signup.asking()] == [signup.pool_a, signup.pool_b]
    assert [pool for pool, _ in signup.asking(signup.misty)] == [signup.pool_a]


def test_asking_for_another_pool_replaces_the_first_request(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    signup.ask(signup.misty, signup.pool_b)
    assert [pool for pool, _ in signup.asking()] == [signup.pool_b]
    assert signup.answer(signup.pool_a, signup.misty_slot, "approve") == "unknown-request"


def test_a_request_can_be_withdrawn_or_declined_and_made_again(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    path = f"/pools/{signup.pool_a}/join-request"
    assert signup.send("DELETE", path, signup.misty) == "ok"
    assert signup.asking() == []
    assert signup.answer(signup.pool_a, signup.misty_slot, "approve") == "unknown-request"

    signup.ask(signup.misty, signup.pool_a)
    assert signup.answer(signup.pool_a, signup.misty_slot, "decline") == "ok"
    assert signup.asking() == []
    assert signup.misty_slot not in signup.members(signup.pool_a)
    assert signup.ask(signup.misty, signup.pool_a) == "ok"


def test_a_coach_in_a_pool_cannot_ask_for_another(signup: SignUp) -> None:
    assert signup.ask(signup.zach, signup.pool_b) == "already-in-a-pool"


def test_adding_a_coach_by_hand_settles_their_request(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    r = signup.league.client.put(
        f"/admin/pools/{signup.pool_b}/order",
        json={"slot_ids": [signup.misty_slot]},
        headers=signup.zach,
    )
    assert r.status_code == 200
    assert signup.asking() == []


def test_requests_end_when_the_draft_starts_or_the_pool_goes(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    signup.ask(signup.brock, signup.pool_b)
    season = signup.season()
    settings = {**season["settings"], "roster_size": 2}
    signup.league.client.put(
        f"/admin/seasons/{signup.season_id}",
        json={"name": "Season 1", "settings": settings},
        headers=signup.zach,
    )
    start = f"/admin/pools/{signup.pool_a}/draft/start"
    assert signup.send("POST", start, signup.zach) == "ok"
    assert [pool for pool, _ in signup.asking()] == [signup.pool_b]
    assert signup.ask(signup.misty, signup.pool_a) == "draft-started"

    assert signup.send("DELETE", f"/admin/pools/{signup.pool_b}", signup.zach) == "ok"
    assert signup.asking() == []


def test_a_request_goes_when_the_coach_leaves(signup: SignUp) -> None:
    signup.ask(signup.misty, signup.pool_a)
    assert signup.league.client.delete("/me", headers=signup.misty).status_code == 204
    assert signup.asking() == []


def test_other_leagues_pools_look_like_they_do_not_exist(signup: SignUp) -> None:
    _, slot = signup.league.store.create_league("Elsewhere")
    outsider = signup.league.session("gary", signup.league.store.create_invite(slot).token)
    assert signup.ask(outsider, signup.pool_a) == "unknown-season"
    assert signup.answer(signup.pool_a, signup.misty_slot, "approve", outsider) == "unknown-season"
