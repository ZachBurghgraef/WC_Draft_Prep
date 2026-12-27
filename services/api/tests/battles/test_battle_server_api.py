"""The examples in `shared/battle-server-api.json`, through the real API. The Battle Server's own
tests check that it sends these requests and understands these answers."""

import json
from pathlib import Path
from typing import Any

from match_fixtures import SERVER, SPECTATOR_VIEW, report, the_match
from room_fixtures import Room
from sqlalchemy import select

from wcd_api.battles.tables import battles

EXAMPLES = json.loads((Path(__file__).parents[4] / "shared/battle-server-api.json").read_text())[
    "examples"
]


def test_answers_the_battle_server_as_in_the_shared_examples(playing: Room) -> None:
    client = playing.league.client
    r = client.put(
        f"/pools/{playing.pool}/tera-captains",
        json={"species_ids": ["mon2"]},
        headers=playing.misty,
    )
    assert r.status_code == 204, r.text
    r = client.post("/me/showdown-link", json={"name": "mistywaterflower"}, headers=playing.misty)
    code = r.json()["code"]

    def answer(name: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
        request = EXAMPLES[name]["request"]
        r = client.request(
            request["method"],
            f"/battle-server{request['path']}",
            json=body or request.get("body"),
            headers=SERVER,
        )
        return {"request": request, "status": r.status_code, "answer": r.json()}

    link = EXAMPLES["right link code"]["request"]["body"]
    bodies = {
        "right link code": {**link, "code": code},
        "finished battle": report(),
        "finished battle that wasn't a match": report(p2="brock", room_id="battle-2"),
    }
    # Linking the new name takes the old one's place, so it goes last.
    names = sorted(EXAMPLES, key=lambda name: name == "right link code")
    assert {name: answer(name, bodies.get(name)) for name in names} == EXAMPLES


def test_a_practice_battle_is_never_saved(playing: Room) -> None:
    def practise(log: str) -> tuple[int, dict[str, Any]]:
        r = playing.league.client.post(
            "/battle-server/practice-stats", json={"spectator_view": log}, headers=SERVER
        )
        return r.status_code, r.json()

    # The two have a Match to play, and it stays unplayed.
    status, stats = practise(SPECTATOR_VIEW)
    assert (status, stats["winner"], stats["margin"]) == (200, "p1", 1)
    assert {p["species"]: p["indirect_kos"] for p in stats["pokemon"]}["Mon 1"] == 1
    assert the_match(playing)["result"] is None
    with playing.league.engine.connect() as db:
        assert db.execute(select(battles)).all() == []

    tie = SPECTATOR_VIEW.partition("|-message|")[0] + "|tie"
    status, stats = practise(tie)
    assert (status, stats["winner"], stats["margin"]) == (200, None, 0)

    status, answer = practise("hello")
    assert (status, answer["detail"]["code"]) == (409, "not-a-battle")


def test_only_the_battle_server_may_ask_for_practice_stats(playing: Room) -> None:
    r = playing.league.client.post("/battle-server/practice-stats", json={"spectator_view": ""})
    assert r.status_code == 401
