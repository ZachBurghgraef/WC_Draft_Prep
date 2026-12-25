"""A draft room with two Coaches, for tests of the Draft and what comes after it."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from access_fixtures import League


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

    def pick(self, headers: dict[str, str], species: str, *, captain: bool = False) -> str:
        """ "ok" or the refusal's code."""
        r = self.league.client.post(
            f"/pools/{self.pool}/draft/picks",
            json={"species_id": species, "tera_captain": captain},
            headers=headers,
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


def waiting_room(league: League) -> Room:
    zach = league.admin()
    misty_slot, misty = league.coach("misty")
    season = league.client.post(
        f"/admin/leagues/{league.league_id}/seasons", json={"name": "Season 1"}, headers=zach
    ).json()
    assert configure(league, season["id"], roster_size=2) == 204
    pool = season["pools"][0]["id"]
    r = league.client.put(
        f"/admin/pools/{pool}/order",
        json={"slot_ids": [league.admin_slot_id, misty_slot]},
        headers=zach,
    )
    assert r.status_code == 200
    return Room(league, season["id"], pool, zach, misty, league.admin_slot_id, misty_slot)
