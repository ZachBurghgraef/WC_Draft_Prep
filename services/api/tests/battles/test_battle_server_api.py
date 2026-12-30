"""The examples in `shared/battle-server-api.json`, through the real API. The Battle Server's own
tests check that it sends these requests and understands these answers."""

import json
from pathlib import Path
from typing import Any

from match_fixtures import SERVER, press, report
from room_fixtures import Room

EXAMPLES = json.loads((Path(__file__).parents[4] / "shared/battle-server-api.json").read_text())[
    "examples"
]


def test_answers_the_battle_server_as_in_the_shared_examples(playing: Room) -> None:
    client = playing.league.client
    press(playing, 1)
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
        "finished battle between two others": report(p2="brock", room_id="battle-2"),
    }
    # Linking the new name takes the old one's place, so it goes last.
    names = sorted(EXAMPLES, key=lambda name: name == "right link code")
    assert {name: answer(name, bodies.get(name)) for name in names} == EXAMPLES
