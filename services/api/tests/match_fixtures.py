"""Two Coaches with finished Drafts, linked Showdown names and a Match to play, plus the log of a
made-up Battle between them."""

from __future__ import annotations

from datetime import date
from typing import Any

from access_fixtures import BATTLE_SERVER_KEY, League
from httpx import Response
from room_fixtures import Room
from sqlalchemy import insert, update

from wcd_api.access.store import coaches
from wcd_api.schedule.tables import matches, weeks

SERVER = {"X-WCD-Battle-Server-Key": BATTLE_SERVER_KEY}

# Zach's Mon 3 beats both of Misty's Pokémon. She poisons Star first, and it faints.
SPECTATOR_VIEW = """\
|j|☆Zach Attack
|player|p1|Zach Attack|1|
|player|p2|Misty W|2|
|teamsize|p1|2
|teamsize|p2|2
|poke|p1|Star, M|
|poke|p1|Mon 3, F|
|poke|p2|Mon 1, F|
|poke|p2|Mon 2|
|start
|switch|p1a: Twinkle|Star, M|100/100
|switch|p2a: Mon 1|Mon 1, F|100/100
|turn|1
|c|☆Misty W|good luck Zach Attack
|move|p2a: Mon 1|Toxic|p1a: Twinkle
|-status|p1a: Twinkle|tox
|-sidestart|p1: Zach Attack|move: Stealth Rock
|
|-damage|p1a: Twinkle|0 fnt|[from] psn
|faint|p1a: Twinkle
|switch|p1a: Mon 3|Mon 3, F|100/100
|turn|2
|move|p1a: Mon 3|Earthquake|p2a: Mon 1
|-damage|p2a: Mon 1|0 fnt
|faint|p2a: Mon 1
|switch|p2a: Mon 2|Mon 2|100/100
|turn|3
|-message|Misty W forfeited.
|win|Zach Attack"""

FULL_LOG = SPECTATOR_VIEW.replace(
    "|-damage|p2a: Mon 1|0 fnt", "|split|p2\n|-damage|p2a: Mon 1|0 fnt\n|-damage|p2a: Mon 1|0 fnt"
)
INPUT_LOG = """\
>start {"formatid":"gen9wcdraftmatch","seed":"sodium,abc"}
>player p1 {"name":"Zach Attack","avatar":"1","rating":1500,"team":"Twinkle|Star|||||||||"}
>player p2 {"name":"Misty W","avatar":"2","team":"Mon 1||||||||||"}
>chat Misty W: good luck
>p1 move earthquake"""


def _set(species: str, **more: Any) -> dict[str, Any]:
    return {"species": species, "ability": "Levitate", "item": "Leftovers", "moves": [], **more}


def report(**changes: Any) -> dict[str, Any]:
    return {
        "match_id": 1,
        "room_id": "battle-gen9wcdraftmatch-1",
        "format_id": "gen9wcdraftmatch",
        "p1": "Zach Attack",
        "p2": "Misty W",
        "teams": {
            "p1": [_set("Star", tera_type="Fire"), _set("Mon 3", moves=["Earthquake"])],
            "p2": [_set("Mon 1", evs={"hp": 252}), _set("Mon 2")],
        },
        "started_at": "2027-01-04T18:00:00Z",
        "ended_at": "2027-01-04T18:30:00Z",
        "spectator_view": SPECTATOR_VIEW,
        "full_log": FULL_LOG,
        "input_log": INPUT_LOG,
        **changes,
    }


def link_names(league: League) -> None:
    with league.engine.begin() as db:
        for person, name in (("zach", "zachattack"), ("misty", "mistyw")):
            db.execute(
                update(coaches)
                .where(coaches.c.discord_username == person)
                .values(showdown_userid=name)
            )


def add_match(room: Room, number: int, *, kind: str = "regular", starts: date) -> int:
    """A week with one Match, Misty against Zach. The ids of both are its number."""
    with room.league.engine.begin() as db:
        db.execute(
            insert(weeks).values(
                id=number, season_id=room.season_id, number=number, kind=kind, starts_on=starts
            )
        )
        db.execute(
            insert(matches).values(
                id=number, week_id=number, slot_a_id=room.misty_slot, slot_b_id=room.zach_slot
            )
        )
    return number


def the_match(room: Room, number: int = 1) -> dict[str, Any]:
    r = room.league.client.get(f"/seasons/{room.season_id}/schedule", headers=room.zach)
    week = next(w for w in r.json() if w["number"] == number)
    found: dict[str, Any] = week["matches"][0]
    return found


def press(room: Room, match_id: int, *who: str) -> None:
    """ "Play this match" on the Match's page."""
    for person in who or ("zach", "misty"):
        path = f"/seasons/{room.season_id}/matches/{match_id}/pass"
        r = room.league.client.put(path, headers=getattr(room, person))
        assert r.status_code == 204, r.text


def start(
    room: Room,
    p1: str = "Zach Attack",
    p2: str = "Misty W",
    teams: dict[str, list[str]] | None = None,
) -> Response:
    """What the Battle Server asks before a Battle."""
    brought = teams or {"p1": ["Star", "Mon 3"], "p2": ["Mon 1", "Mon 2"]}
    body = {
        side: {"name": name, "team": [{"species": s} for s in brought[side]]}
        for side, name in (("p1", p1), ("p2", p2))
    }
    r: Response = room.league.client.post("/battle-server/match", json=body, headers=SERVER)
    return r


def tell(room: Room, **changes: Any) -> tuple[int, dict[str, Any]]:
    """What the Battle Server sends when a Battle ends, and the answer."""
    r = room.league.client.post("/battle-server/battles", json=report(**changes), headers=SERVER)
    return r.status_code, r.json()
