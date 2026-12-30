"""Seam: what the Battle Server reports when a Battle ends, and what the League then sees."""

import json
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from access_fixtures import League
from match_fixtures import SERVER, SPECTATOR_VIEW, add_match, tell, the_match
from room_fixtures import Room
from sqlalchemy import select, update

from wcd_api.battles.logs import unpack
from wcd_api.battles.tables import battle_logs, battles
from wcd_api.schedule.tables import matches


def stats(room: Room, battle_id: int) -> dict[str, Any]:
    r = room.league.client.get(
        f"/leagues/{room.league.league_id}/battles/{battle_id}/stats", headers=room.misty
    )
    assert r.status_code == 200, r.text
    body: dict[str, Any] = r.json()
    return body


def test_a_finished_battle_decides_the_match(playing: Room) -> None:
    status, body = tell(playing)
    assert status == 201
    match = the_match(playing)
    assert match["result"] == {
        "result": "battle",
        "winner_slot_id": playing.zach_slot,
        "margin": 1,  # Misty gave up with one left
    }
    assert match["battle_id"] == body["battle_id"]

    r = playing.league.client.get(f"/seasons/{playing.season_id}/standings", headers=playing.misty)
    rows = {s["slot_id"]: s for s in r.json()[0]["rows"]}
    assert (rows[playing.zach_slot]["wins"], rows[playing.zach_slot]["differential"]) == (1, 1)
    assert (rows[playing.misty_slot]["losses"], rows[playing.misty_slot]["differential"]) == (1, -1)


def test_everyone_in_the_league_sees_each_pokemons_stats_and_exact_set(playing: Room) -> None:
    battle = stats(playing, tell(playing)[1]["battle_id"])
    assert battle["replay_id"] is None
    seen = {p["species_id"]: p for p in battle["pokemon"]}
    assert set(seen) == {"star", "mon3", "mon1", "mon2"}
    assert (seen["mon3"]["slot_id"], seen["mon3"]["kos"]) == (playing.zach_slot, 1)
    assert (seen["mon1"]["indirect_kos"], seen["mon1"]["fainted"]) == (1, True)
    assert seen["mon1"]["revealed"] == {"move: Toxic": 1}
    assert seen["mon1"]["set"]["evs"] == {"hp": 252}
    assert seen["star"]["set"]["tera_type"] == "Fire"
    assert seen["mon3"]["set"]["moves"] == ["Earthquake"]


def test_adds_up_the_season(playing: Room) -> None:
    add_match(playing, 2, starts=date(2027, 1, 11))
    assert tell(playing)[0] == 201
    assert tell(playing, room_id="battle-2")[0] == 201

    path = f"/seasons/{playing.season_id}/pokemon-stats"
    r = playing.league.client.get(path, headers=playing.misty)
    totals = {(p["slot_id"], p["species_id"]): p for p in r.json()}
    mon3 = totals[playing.zach_slot, "mon3"]
    assert (mon3["battles"], mon3["kos"], mon3["faints"]) == (2, 2, 0)
    assert totals[playing.misty_slot, "mon1"]["indirect_kos"] == 2
    toxic = totals[playing.misty_slot, "mon1"]
    assert (toxic["statuses"], toxic["status_damage"], toxic["hazard_damage"]) == (2, 200, 0)

    with playing.league.engine.begin() as db:  # an Admin calls the first one a Forfeit
        db.execute(update(matches).where(matches.c.id == 1).values(result="forfeit"))
    r = playing.league.client.get(path, headers=playing.misty)
    assert {p["battles"] for p in r.json()} == {1}
    assert the_match(playing)["battle_id"] is None


def test_hands_out_the_damage_an_item_saved_a_pokemon_from(playing: Room) -> None:
    log = SPECTATOR_VIEW.replace(
        "|move|p1a: Mon 3|Earthquake",
        "|switch|p2a: Mon 2|Mon 2|100/100\n|move|p1a: Mon 3|Earthquake|p2a: Mon 2\n"
        "|-enditem|p2a: Mon 2|Focus Sash\n|-damage|p2a: Mon 2|1/100\n|turn|3\n"
        "|switch|p2a: Mon 1|Mon 1, F|100/100\n|turn|4\n|move|p1a: Mon 3|Earthquake",
    ).replace(
        "|switch|p2a: Mon 2|Mon 2|100/100\n|turn|3", "|switch|p2a: Mon 2|Mon 2|1/100\n|turn|5"
    )
    battle = stats(playing, tell(playing, spectator_view=log)[1]["battle_id"])
    path = f"/seasons/{playing.season_id}/pokemon-stats"
    season = playing.league.client.get(path, headers=playing.misty).json()
    for pokemon in (battle["pokemon"], season):
        (mon2,) = (p for p in pokemon if p["species_id"] == "mon2")
        assert (mon2["absorbed"], mon2["saved_by_item"]) == (99, 99)


def test_hands_out_both_sets_with_every_defense_boost(playing: Room) -> None:
    log = SPECTATOR_VIEW.replace(
        "|move|p1a: Mon 3|Earthquake",
        "|move|p1a: Mon 3|Iron Defense|p1a: Mon 3\n|-boost|p1a: Mon 3|def|2\n"
        "|move|p1a: Mon 3|Earthquake",
    )
    assert tell(playing, spectator_view=log)[0] == 201
    path = f"/seasons/{playing.season_id}/defense-boosts"
    (boost,) = playing.league.client.get(path, headers=playing.misty).json()
    assert (boost["slot_id"], boost["species_id"]) == (playing.zach_slot, "mon3")
    assert (boost["turn"], boost["move"], boost["user"]["hp"]) == (2, "Iron Defense", 1)
    assert boost["user_set"]["moves"] == ["Earthquake"]
    assert boost["foe_set"]["evs"] == {"hp": 252}


def test_logs_are_saved_without_showdown_names_or_chat(playing: Room) -> None:
    tell(playing)
    with playing.league.engine.connect() as db:
        row = db.execute(select(battle_logs)).one()
    logs = [unpack(row.spectator_view), unpack(row.full_log), unpack(row.input_log)]
    for log in logs:
        assert log
        for word in ("Zach", "Misty", "good luck", "1500"):
            assert word not in log
    spectator, full, given = logs
    assert spectator is not None
    assert "|win|p1" in spectator
    assert "|-message|p2 forfeited." in spectator
    assert "|-sidestart|p1: p1|move: Stealth Rock" in spectator
    assert full is not None
    assert "|split|p2" in full
    assert given is not None
    assert '"seed":"sodium,abc"' in given
    assert "Twinkle|Star" in given


def test_everyone_in_the_league_can_watch_it_again(playing: Room) -> None:
    battle_id = tell(playing)[1]["battle_id"]
    path = f"/leagues/{playing.league.league_id}/battles/{battle_id}"
    for headers in (playing.zach, playing.misty, playing.league.coach("brock")[1]):
        r = playing.league.client.get(path, headers=headers)
        assert r.status_code == 200, r.text
        battle = r.json()
        assert (battle["p1_slot_id"], battle["p2_slot_id"]) == (
            playing.zach_slot,
            playing.misty_slot,
        )
        assert battle["spectator_view"].endswith("|-message|p2 forfeited.\n|win|p1")
        assert "|split|p2" in battle["full_log"]
        assert not battle["am_playing"]  # it's over


def test_being_told_twice_saves_it_once(playing: Room) -> None:
    add_match(playing, 2, starts=date(2027, 1, 11))
    first, again = tell(playing), tell(playing)
    assert first == again
    assert the_match(playing, 2)["result"] is None


def test_matches_are_decided_in_the_order_they_are_scheduled(playing: Room) -> None:
    add_match(playing, 2, starts=date(2027, 1, 11))
    tell(playing)
    assert the_match(playing, 2)["result"] is None
    tell(playing, room_id="battle-2")
    assert the_match(playing, 2)["result"] is not None


def test_a_battle_that_is_not_a_match_is_not_saved(playing: Room) -> None:
    tell(playing)
    status, body = tell(playing, room_id="battle-2")  # nothing left to play
    assert (status, body["detail"]["code"]) == (409, "not-a-match")
    status, body = tell(playing, room_id="battle-3", p2="brock")
    assert (status, body["detail"]["code"]) == (409, "not-a-match")
    with playing.league.engine.connect() as db:
        assert len(db.execute(select(battles)).all()) == 1


def test_a_hidden_rivalry_match_waits_for_its_week(playing: Room) -> None:
    """Or two Coaches could find out who they play by starting a Battle."""
    tell(playing)
    add_match(playing, 2, kind="rivalry", starts=date(2027, 1, 11))

    def ask() -> int:
        r = playing.league.client.get(
            "/battle-server/match", params={"p1": "Misty W", "p2": "zachattack"}, headers=SERVER
        )
        return int(r.status_code)

    assert ask() == 409
    playing.league.clock.advance(timedelta(days=8))
    assert ask() == 200


def test_a_battle_nobody_won_decides_nothing(playing: Room) -> None:
    for log in ("|player|p1|Zach Attack|\n|player|p2|Misty W|\n|tie", "nonsense"):
        assert tell(playing, spectator_view=log)[0] == 409
    assert the_match(playing)["result"] is None


def test_only_the_battle_server_may_report(playing: Room) -> None:
    client = playing.league.client
    for method, path in (
        ("POST", "/battle-server/battles"),
        ("POST", "/battle-server/team-check"),
        ("GET", "/battle-server/match?p1=a&p2=b"),
    ):
        for headers in ({}, playing.league.admin()):
            assert client.request(method, path, json={}, headers=headers).status_code == 401, path


def test_another_league_cannot_read_it(playing: Room, league: League) -> None:
    battle_id = tell(playing)[1]["battle_id"]
    other_league, slot = league.store.create_league("Another League")
    gary = league.session("gary", league.store.create_invite(slot).token)
    for path in (
        f"/leagues/{league.league_id}/battles/{battle_id}",
        f"/leagues/{other_league}/battles/{battle_id}",
        f"/leagues/{league.league_id}/battles/{battle_id}/stats",
        f"/leagues/{other_league}/battles/{battle_id}/stats",
        f"/seasons/{playing.season_id}/pokemon-stats",
        f"/seasons/{playing.season_id}/defense-boosts",
    ):
        assert league.client.get(path, headers=gary).status_code == 404, path


def test_reads_what_the_battle_server_really_sends(playing: Room) -> None:
    """A Battle recorded by services/showdown/tests/end-to-end.test.ts."""
    recorded = json.loads((Path(__file__).parent / "recorded_battle.json").read_text())
    surge, misty = ("p1", "p2") if recorded["p1"] == "surge" else ("p2", "p1")
    status, body = tell(playing, **{**recorded, surge: "zachattack", misty: "mistyw"})
    assert status == 201, body
    assert the_match(playing)["result"]["margin"] == 2
    seen = [
        p for p in stats(playing, body["battle_id"])["pokemon"] if p["species_id"] == "garchomp"
    ]
    assert (seen[0]["kos"], seen[0]["set"]["tera_type"]) == (1, "Ghost")
    assert seen[0]["set"]["evs"]["hp"] == 252
