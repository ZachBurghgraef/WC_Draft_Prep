"""The cases in `shared/draft-rules.json`, through the real API: a League, a Season, a Draft and
the step itself. The site's copy of the rules answers the same cases in
`apps/web/src/lib/season/draft-rules.test.ts`, so the two can't drift apart."""

import json
from collections.abc import Callable, Iterator
from pathlib import Path
from typing import Any

import pytest
from access_fixtures import League, make_league
from room_fixtures import Room, configure

from wcd_api.season.format import DefaultTierList, format_from_dex

SHARED = json.loads((Path(__file__).parents[4] / "shared/draft-rules.json").read_text())
Case = dict[str, Any]


def cases(kind: str) -> Callable[..., Any]:
    return pytest.mark.parametrize("case", [pytest.param(c, id=c["name"]) for c in SHARED[kind]])


@pytest.fixture
def shared_league(tmp_path: Path) -> Iterator[League]:
    """A League whose Pokémon and prices are the shared ones."""
    pokemon: dict[str, dict[str, Any]] = SHARED["pokemon"]
    dex = {
        "format": {"id": "gen9-singles-6v6", "name": "[Gen 9] 6v6 Singles"},
        "species": [
            {"id": id_, "name": p["name"], "num": p["number"], "tier": "OU"}
            for id_, p in pokemon.items()
        ],
    }
    prices = {
        kind: {id_: p[kind] for id_, p in pokemon.items() if p[kind] is not None}
        for kind in ("points", "tera_points")
    }
    banned = frozenset(id_ for id_, p in pokemon.items() if p.get("banned"))
    tiers = DefaultTierList("Shared cases", prices["points"], prices["tera_points"], banned)
    yield from make_league(tmp_path, format_from_dex(dex, tiers))


def drafted(league: League, case: Case) -> Room:
    """The Draft once Zach has the case's Roster and Misty, if she's in it, has the rival's."""
    zach, admin_slot = league.admin(), league.admin_slot_id
    mine, rival = case["roster"], case.get("rival", [])
    season = league.client.post(
        f"/admin/leagues/{league.league_id}/seasons", json={"name": "Season 1"}, headers=zach
    ).json()
    assert configure(league, season["id"], **SHARED["limits"]) == 204
    order, misty_slot, misty = [admin_slot], 0, zach
    if rival:
        misty_slot, misty = league.coach("misty")
        # In a Snake Draft this decides who has one Pokémon more when it's Zach's turn.
        zach_first = (len(rival) > len(mine)) == (len(mine) % 2 == 1)
        order = [admin_slot, misty_slot] if zach_first else [misty_slot, admin_slot]
    pool = season["pools"][0]["id"]
    r = league.client.put(f"/admin/pools/{pool}/order", json={"slot_ids": order}, headers=zach)
    assert r.status_code == 200, r.text
    room = Room(league, season["id"], pool, zach, misty, admin_slot, misty_slot)
    assert room.admin("start") == "ok"
    waiting = {admin_slot: list(mine), misty_slot: list(rival)}
    while any(waiting.values()):
        on_turn = room.see()["turn"]["slot_id"]
        species = waiting[on_turn].pop(0)
        captain = on_turn == admin_slot and species in case.get("captains", [])
        headers = zach if on_turn == admin_slot else misty
        assert room.pick(headers, species, captain=captain) == "ok"
    return room


def check(room: Room, case: Case, refused: str | None) -> None:
    assert refused == case["refused"]
    if refused is None:
        coach = next(c for c in room.see()["coaches"] if c["slot_id"] == room.zach_slot)
        assert coach["points_left"] == case["points_left"]
        if "most_for_next_pick" in case:
            assert coach["most_for_next_pick"] == case["most_for_next_pick"]


def send(room: Room, method: str, path: str, body: dict[str, Any]) -> str | None:
    """None, or the refusal's code."""
    r = room.league.client.request(
        method, f"/pools/{room.pool}/{path}", json=body, headers=room.zach
    )
    return None if r.status_code == 204 else str(r.json()["detail"]["code"])


@cases("picks")
def test_picks(shared_league: League, case: Case) -> None:
    room = drafted(shared_league, case)
    body = {"species_id": case["pick"], "tera_captain": case.get("captain", False)}
    check(room, case, send(room, "POST", "draft/picks", body))


@cases("captains")
def test_naming_tera_captains(shared_league: League, case: Case) -> None:
    room = drafted(shared_league, case)
    check(room, case, send(room, "PUT", "tera-captains", {"species_ids": case["choose"]}))


@cases("trades")
def test_free_agent_trades(shared_league: League, case: Case) -> None:
    room = drafted(shared_league, case)
    body = {"drop": case["drop"], "add": case["add"]}
    check(room, case, send(room, "POST", "trades", body))
