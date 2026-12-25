"""M2: the live draft room. Seam: the HTTP API with a clock the test controls. The rules of
the Draft itself are in `test_draft_engine.py`."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from datetime import timedelta
from typing import Any

import pytest
from access_fixtures import League

from wcd_api.season import routes

MINUTE = timedelta(minutes=1)


@dataclass
class Room:
    """A Pool of Zach (the Admin) and Misty, two Pokémon each, with Zach picking first."""

    league: League
    season_id: int
    pool: int
    zach: dict[str, str]
    misty: dict[str, str]
    zach_slot: int
    misty_slot: int

    def see(self, headers: dict[str, str] | None = None, **params: int) -> dict[str, Any]:
        r = self.league.client.get(
            f"/pools/{self.pool}/draft", headers=headers or self.zach, params=params
        )
        assert r.status_code == 200, r.text
        body: dict[str, Any] = r.json()
        return body

    def pick(self, headers: dict[str, str], species: str) -> str:
        """ "ok" or the refusal's code."""
        r = self.league.client.post(
            f"/pools/{self.pool}/draft/picks", json={"species_id": species}, headers=headers
        )
        return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])

    def admin(self, step: str) -> str:
        r = self.league.client.post(
            f"/admin/pools/{self.pool}/draft/{step}", headers=self.league.admin()
        )
        return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])

    def roster(self, slot: int) -> list[str]:
        coach = next(c for c in self.see()["coaches"] if c["slot_id"] == slot)
        return [p["species_id"] for p in coach["roster"]]

    def finish(self) -> None:
        for headers, species in (
            (self.zach, "star"),
            (self.misty, "mon1"),
            (self.misty, "mon2"),
            (self.zach, "mon3"),
        ):
            assert self.pick(headers, species) == "ok"


def configure(league: League, season_id: int, **changes: Any) -> int:
    season = league.client.get(f"/leagues/{league.league_id}/season", headers=league.admin()).json()
    body = {"name": "Season 1", "settings": {**season["settings"], **changes}}
    r = league.client.put(f"/admin/seasons/{season_id}", json=body, headers=league.admin())
    return int(r.status_code)


@pytest.fixture
def waiting(league: League) -> Room:
    zach = league.admin()
    misty_slot, misty = league.coach("misty")
    season = league.client.post(
        f"/admin/leagues/{league.league_id}/seasons", json={"name": "Season 1"}, headers=zach
    ).json()
    assert configure(league, season["id"], roster_size=2) == 204
    pool = season["pools"][0]["id"]
    return Room(league, season["id"], pool, zach, misty, league.admin_slot_id, misty_slot)


@pytest.fixture
def room(waiting: Room) -> Room:
    assert waiting.admin("start") == "ok"
    return waiting


def test_the_room_waits_until_an_admin_starts_the_draft(waiting: Room) -> None:
    seen = waiting.see(waiting.misty)
    assert (seen["status"], seen["version"], seen["turn"]) == ("waiting", 0, None)
    assert [c["name"] for c in seen["coaches"]] == ["zach", "misty"]
    assert waiting.pick(waiting.zach, "star") == "not-started"
    assert waiting.admin("start") == "ok"
    assert waiting.admin("start") == "draft-started"
    seen = waiting.see(waiting.misty)
    assert (seen["status"], seen["seconds_left"]) == ("live", 300)
    assert seen["turn"] == {"slot_id": waiting.zach_slot, "round": 1, "picks_left": 1}


def test_every_coach_sees_each_pick_and_the_budgets(room: Room) -> None:
    assert room.pick(room.misty, "mon1") == "not-your-turn"
    assert room.pick(room.zach, "star") == "ok"
    seen = room.see(room.misty)
    zach = seen["coaches"][0]
    assert zach["roster"] == [{"species_id": "star", "points": 19, "round": 1, "catch_up": False}]
    assert (zach["points_left"], zach["most_for_next_pick"]) == (71, 71)
    assert seen["turn"]["slot_id"] == room.misty_slot
    assert seen["up_next"] == [room.misty_slot, room.zach_slot]
    assert room.pick(room.misty, "star") == "taken"
    assert room.pick(room.misty, "koraidon") == "not-draftable"
    assert room.pick(room.misty, "unpriced") == "not-draftable"


def test_the_timer_skips_a_coach_and_they_catch_up_on_one_timer(room: Room) -> None:
    room.league.clock.advance(5 * MINUTE)
    assert room.pick(room.zach, "star") == "not-your-turn"
    seen = room.see()
    assert (seen["turn"]["slot_id"], seen["seconds_left"]) == (room.misty_slot, 300)
    assert (seen["coaches"][0]["owed"], seen["last_was_skip"]) == (1, True)
    room.pick(room.misty, "mon1")
    room.pick(room.misty, "mon2")

    assert room.see()["turn"] == {"slot_id": room.zach_slot, "round": 2, "picks_left": 2}
    room.league.clock.advance(2 * MINUTE)
    assert room.pick(room.zach, "mon3") == "ok"
    assert room.see()["seconds_left"] == 180  # the same timer covers both Picks
    assert room.pick(room.zach, "mon4") == "ok"
    assert room.see()["status"] == "done"


def test_a_new_turn_gets_a_full_timer(room: Room) -> None:
    room.league.clock.advance(2 * MINUTE)
    room.pick(room.zach, "star")
    assert room.see()["seconds_left"] == 300


def test_timers_run_out_with_nobody_watching(room: Room) -> None:
    room.league.clock.advance(5 * MINUTE)
    room.league.seasons.expire_turns()
    assert room.league.seasons.version(room.pool) == 2


def test_the_draft_pauses_itself_when_nobody_is_picking(room: Room) -> None:
    for _ in range(2):
        room.league.clock.advance(5 * MINUTE)
        room.league.seasons.expire_turns()
    seen = room.see()
    assert (seen["status"], seen["pause_reason"]) == ("paused", "nobody-picking")
    room.league.clock.advance(60 * MINUTE)
    assert room.see()["version"] == seen["version"]
    assert room.admin("resume") == "ok"
    assert room.see()["seconds_left"] == 300


def test_a_coach_is_not_skipped_because_the_server_was_down(room: Room) -> None:
    room.league.clock.advance(30 * MINUTE)  # nothing checked the timers for half an hour
    seen = room.see()
    assert (seen["turn"]["slot_id"], seen["seconds_left"]) == (room.zach_slot, 300)
    assert seen["coaches"][0]["owed"] == 0


def test_an_admin_pauses_and_resumes_with_the_time_that_was_left(room: Room) -> None:
    room.league.clock.advance(2 * MINUTE)
    assert room.admin("pause") == "ok"
    assert room.admin("pause") == "not-live"
    room.league.clock.advance(60 * MINUTE)
    assert room.pick(room.zach, "star") == "paused"
    assert room.see()["seconds_left"] == 180
    assert room.admin("resume") == "ok"
    assert room.admin("resume") == "not-paused"
    assert room.pick(room.zach, "star") == "ok"


def test_an_admin_undoes_the_last_pick(room: Room) -> None:
    assert room.admin("undo") == "nothing-to-undo"
    room.pick(room.zach, "star")
    room.league.clock.advance(MINUTE)
    assert room.admin("undo") == "ok"
    seen = room.see()
    assert (seen["turn"]["slot_id"], seen["seconds_left"]) == (room.zach_slot, 300)
    assert room.pick(room.zach, "mon1") == "ok"  # and a different Pick can take its place
    assert room.roster(room.zach_slot) == ["mon1"]


def test_undoing_the_last_pick_of_a_finished_draft_reopens_it_paused(room: Room) -> None:
    room.finish()
    captains = f"/pools/{room.pool}/tera-captains"
    client = room.league.client
    assert (
        client.put(captains, json={"species_ids": ["mon3"]}, headers=room.zach).status_code == 204
    )
    assert room.admin("undo") == "ok"
    seen = room.see()
    assert (seen["status"], seen["coaches"][0]["tera_captains"]) == ("paused", [])
    assert seen["turn"]["slot_id"] == room.zach_slot


def test_an_admin_can_end_a_draft_whose_last_coach_never_comes_back(room: Room) -> None:
    assert room.admin("finish") == "rounds-left"
    room.pick(room.zach, "star")
    for _ in range(2):  # Misty picks last in round 1 and first in round 2
        room.league.clock.advance(5 * MINUTE)
        room.league.seasons.expire_turns()
    room.pick(room.zach, "mon3")
    assert room.see()["can_finish"]
    assert room.admin("finish") == "ok"
    assert room.see()["status"] == "done"
    assert room.roster(room.misty_slot) == []


def test_tera_captains_are_named_after_the_draft_by_their_own_coach(room: Room) -> None:
    url = f"/pools/{room.pool}/tera-captains"

    def name(headers: dict[str, str], *species: str) -> str:
        r = room.league.client.put(url, json={"species_ids": species}, headers=headers)
        return "ok" if r.status_code == 204 else str(r.json()["detail"]["code"])

    assert name(room.zach) == "draft-running"
    room.finish()
    assert name(room.misty, "star") == "not-on-roster"
    assert name(room.zach, "star", "mon3") == "ok"
    assert name(room.zach, "star") == "ok"  # replaces the first choice
    assert [c["tera_captains"] for c in room.see(room.misty)["coaches"]] == [["star"], []]


def test_captain_prices_come_out_of_the_same_budget(room: Room) -> None:
    def name(headers: dict[str, str], *species: str) -> int:
        url = f"/pools/{room.pool}/tera-captains"
        r = room.league.client.put(url, json={"species_ids": species}, headers=headers)
        return int(r.status_code)

    def points_left() -> list[int]:
        return [c["points_left"] for c in room.see()["coaches"]]

    room.pick(room.zach, "star")
    for headers, species in ((room.misty, "mon1"), (room.misty, "mon5"), (room.zach, "mon3")):
        room.pick(headers, species)
    assert points_left() == [70, 88]
    assert name(room.zach, "star", "mon3") == 204  # Star is 19 points, or 22 as a captain
    assert name(room.misty, "mon5") == 409  # can't be one
    assert points_left() == [67, 88]
    assert name(room.zach) == 204
    assert points_left() == [70, 88]


def test_rules_and_order_are_fixed_once_a_draft_starts_but_the_timer_is_not(room: Room) -> None:
    league, client = room.league, room.league.client
    assert configure(league, room.season_id, point_budget=100) == 409
    assert configure(league, room.season_id, pick_timer_seconds=60) == 204
    for method, url, body in (
        (
            "PUT",
            f"/admin/seasons/{room.season_id}/tier-list/star",
            {"points": 1, "tera_points": 1, "banned": False},
        ),
        ("POST", f"/admin/seasons/{room.season_id}/tier-list/import", {"text": "Star, 1"}),
        ("POST", f"/admin/seasons/{room.season_id}/tier-list/reset", None),
        ("PUT", f"/admin/pools/{room.pool}/order", {"slot_ids": [room.misty_slot]}),
        ("POST", f"/admin/pools/{room.pool}/shuffle", None),
        ("DELETE", f"/admin/pools/{room.pool}", None),
    ):
        r = client.request(method, url, json=body, headers=room.zach)
        assert (r.status_code, r.json()["detail"]["code"]) == (409, "draft-started"), url
    room.pick(room.zach, "star")
    assert room.see()["seconds_left"] == 60


def test_a_coach_cannot_pick_in_another_pools_draft_but_both_can_draft_the_same_pokemon(
    room: Room,
) -> None:
    league = room.league
    brock_slot, brock = league.coach("brock")
    pool_b = league.client.post(
        f"/admin/seasons/{room.season_id}/pools", json={"name": "Pool B"}, headers=league.admin()
    ).json()["id"]

    def order(*slots: int) -> int:
        r = league.client.put(
            f"/admin/pools/{pool_b}/order", json={"slot_ids": slots}, headers=league.admin()
        )
        return int(r.status_code)

    assert order(brock_slot, room.misty_slot) == 409  # Misty is already drafting in Pool A
    assert order(brock_slot) == 200
    assert room.pick(brock, "star") == "not-your-turn"
    assert room.see(brock)["status"] == "live"  # he can watch

    b = Room(league, room.season_id, pool_b, room.zach, brock, 0, brock_slot)
    assert b.admin("start") == "ok"
    assert room.pick(room.zach, "star") == "ok"
    assert b.pick(room.zach, "mon1") == "not-your-turn"
    assert b.pick(brock, "star") == "ok"


@pytest.mark.parametrize(
    ("changes", "code"),
    [({"roster_size": 20}, "ok"), ({"roster_size": 20, "point_budget": 19}, "budget-too-small")],
)
def test_a_draft_nobody_could_finish_does_not_start(
    waiting: Room, changes: dict[str, int], code: str
) -> None:
    configure(waiting.league, waiting.season_id, **changes)
    assert waiting.admin("start") == code


def test_a_draft_needs_enough_priced_pokemon_and_a_coach_in_every_slot(waiting: Room) -> None:
    league = waiting.league
    empty, _ = league.new_invite("Slot 9")
    url = f"/admin/pools/{waiting.pool}/order"
    slots = [waiting.zach_slot, waiting.misty_slot]
    league.client.put(url, json={"slot_ids": [*slots, empty]}, headers=league.admin())
    assert waiting.admin("start") == "open-slots"
    league.client.put(url, json={"slot_ids": slots}, headers=league.admin())
    league.client.post(
        f"/admin/seasons/{waiting.season_id}/tier-list/import",
        json={"text": "Star, 1\nMon 1, 1\nMon 2, 1"},
        headers=league.admin(),
    )
    assert waiting.admin("start") == "short-tier-list"


def test_the_slot_keeps_its_roster_when_a_coach_leaves_mid_draft(room: Room) -> None:
    room.pick(room.zach, "star")
    room.pick(room.misty, "mon1")
    client, admin = room.league.client, room.league.admin()
    client.post(
        f"/seasons/{room.season_id}/boards",
        json={"name": "Secret plan", "species": ["star"]},
        headers=room.misty,
    )
    client.delete(f"/admin/slots/{room.misty_slot}/coach", headers=admin)
    assert room.roster(room.misty_slot) == ["mon1"]
    invite = client.post(f"/admin/slots/{room.misty_slot}/invite", headers=admin).json()["token"]
    erika = room.league.session("erika", invite)
    assert client.get(f"/seasons/{room.season_id}/boards", headers=erika).json() == []
    assert room.pick(erika, "mon2") == "ok"
    assert room.roster(room.misty_slot) == ["mon1", "mon2"]


def test_only_one_of_two_picks_at_the_same_moment_counts(room: Room) -> None:
    with ThreadPoolExecutor(2) as pool:
        results = list(pool.map(lambda s: room.pick(room.zach, s), ["mon1", "mon2"]))
    assert sorted(results) == ["not-your-turn", "ok"]
    assert len(room.roster(room.zach_slot)) == 1


def test_a_waiting_page_hears_about_a_pick_straight_away(
    room: Room, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(routes, "CHECK_SECONDS", 0.01)
    version = room.see()["version"]
    with ThreadPoolExecutor(1) as pool:
        waiting = pool.submit(room.see, room.misty, after=version)
        room.pick(room.zach, "star")
        seen = waiting.result(timeout=10)
    assert seen["version"] > version
    assert seen["turn"]["slot_id"] == room.misty_slot

    monkeypatch.setattr(routes, "LONGEST_WAIT_SECONDS", 0)
    assert room.see(after=seen["version"])["version"] == seen["version"]  # nothing new: same again


def test_planner_boards_are_private_to_their_coach(waiting: Room) -> None:
    client, url = waiting.league.client, f"/seasons/{waiting.season_id}/boards"
    board = client.post(
        url, json={"name": "Plan A", "species": ["star", "mon1"]}, headers=waiting.misty
    ).json()
    one = f"{url}/{board['id']}"
    changed = {"name": "Plan B", "species": ["mon2"]}
    assert client.get(url, headers=waiting.zach).json() == []
    assert client.put(one, json=changed, headers=waiting.zach).status_code == 404
    client.delete(one, headers=waiting.zach)
    assert client.put(one, json=changed, headers=waiting.misty).status_code == 200
    assert client.get(url, headers=waiting.misty).json() == [{"id": board["id"], **changed}]
    r = client.post(url, json={"name": "x", "species": ["missingno"]}, headers=waiting.misty)
    assert r.status_code == 404
    client.delete(one, headers=waiting.misty)
    assert client.get(url, headers=waiting.misty).json() == []
