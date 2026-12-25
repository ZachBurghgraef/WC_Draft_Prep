"""Signing up for a Season: a Coach asks, an Admin puts them in a Pool. Seam: the HTTP API."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import timedelta
from typing import Any

import pytest
from access_fixtures import League

Headers = dict[str, str]


@dataclass
class SignUp:
    """A new Season with two empty Pools. Zach is the Admin."""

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

    def waiting(self, headers: Headers | None = None) -> list[int]:
        return [s["slot_id"] for s in self.season(headers)["sign_ups"]]

    def members(self, pool: int) -> list[int]:
        found = next(p for p in self.season()["pools"] if p["id"] == pool)
        return [s["slot_id"] for s in found["order"]]

    def send(self, method: str, path: str, headers: Headers, body: object = None) -> str:
        """ "ok" or the refusal's code."""
        r = self.league.client.request(method, path, headers=headers, json=body)
        return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])

    def sign_up(self, headers: Headers) -> str:
        return self.send("PUT", f"/seasons/{self.season_id}/sign-up", headers)

    def decline(self, slot: int, headers: Headers | None = None) -> str:
        path = f"/admin/seasons/{self.season_id}/sign-ups/{slot}"
        return self.send("DELETE", path, headers or self.zach)

    def put_in(self, pool: int, *slots: int) -> None:
        r = self.league.client.put(
            f"/admin/pools/{pool}/order", json={"slot_ids": slots}, headers=self.zach
        )
        assert r.status_code == 200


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


def test_a_new_season_has_nobody_in_it(signup: SignUp) -> None:
    assert signup.members(signup.pool_a) == []
    assert signup.waiting() == []


def test_a_coach_plays_only_once_an_admin_puts_them_in_a_pool(signup: SignUp) -> None:
    assert signup.sign_up(signup.misty) == "ok"
    assert signup.waiting() == [signup.misty_slot]
    assert signup.season(signup.misty)["my_pool_id"] is None

    signup.put_in(signup.pool_b, signup.misty_slot)
    assert signup.season(signup.misty)["my_pool_id"] == signup.pool_b
    assert signup.waiting() == []


def test_coaches_see_their_own_sign_up_and_admins_see_all_in_order(signup: SignUp) -> None:
    signup.sign_up(signup.brock)
    signup.league.clock.advance(timedelta(minutes=1))
    signup.sign_up(signup.misty)
    signup.sign_up(signup.brock)  # again: he keeps his place
    assert signup.waiting() == [signup.brock_slot, signup.misty_slot]
    assert signup.waiting(signup.misty) == [signup.misty_slot]


def test_a_sign_up_can_be_taken_back_or_declined_and_made_again(signup: SignUp) -> None:
    signup.sign_up(signup.misty)
    path = f"/seasons/{signup.season_id}/sign-up"
    assert signup.send("DELETE", path, signup.misty) == "ok"
    assert signup.waiting() == []

    signup.sign_up(signup.misty)
    assert signup.decline(signup.misty_slot) == "ok"
    assert signup.waiting() == []
    assert signup.sign_up(signup.misty) == "ok"


def test_only_an_admin_can_decline(signup: SignUp) -> None:
    signup.sign_up(signup.misty)
    assert signup.decline(signup.misty_slot, signup.brock) == "admins-only"
    assert signup.waiting() == [signup.misty_slot]


def test_a_coach_in_a_pool_cannot_sign_up(signup: SignUp) -> None:
    signup.put_in(signup.pool_a, signup.misty_slot)
    assert signup.sign_up(signup.misty) == "already-in-a-pool"


def test_a_sign_up_goes_when_the_coach_leaves(signup: SignUp) -> None:
    signup.sign_up(signup.misty)
    assert signup.league.client.delete("/me", headers=signup.misty).status_code == 204
    assert signup.waiting() == []


def test_other_leagues_seasons_look_like_they_do_not_exist(signup: SignUp) -> None:
    _, slot = signup.league.store.create_league("Elsewhere")
    outsider = signup.league.session("gary", signup.league.store.create_invite(slot).token)
    assert signup.sign_up(outsider) == "unknown-season"
    assert signup.decline(signup.misty_slot, outsider) == "unknown-season"
