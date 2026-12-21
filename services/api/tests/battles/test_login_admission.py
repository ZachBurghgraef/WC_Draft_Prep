"""M1/M3: the Battle Server's roster login filter asks the API whether a Showdown user may log
in (ADR 0007, ADR 0010). Only a Showdown username linked to a Coach who holds a Coach Slot is
admitted, and a link is made only when the name's owner proves it: they log in to the Battle
Server as that name and type the one-time code from the site. Seam: the HTTP API.
"""

from datetime import timedelta

from access_fixtures import BATTLE_SERVER_KEY, League

KEY = {"X-WCD-Battle-Server-Key": BATTLE_SERVER_KEY}


def admission(league: League, name: str) -> dict[str, bool]:
    r = league.client.get(f"/battle-server/admission/{name}", headers=KEY)
    assert r.status_code == 200
    return dict(r.json())


def request_link(league: League, headers: dict[str, str], name: str) -> str:
    r = league.client.post("/me/showdown-link", json={"name": name}, headers=headers)
    assert r.status_code == 201, r.json()
    return str(r.json()["code"])


def confirm(league: League, name: str, code: str) -> int:
    """What the Battle Server sends when `name`, logged in, types `/leaguelink code`."""
    r = league.client.post(
        "/battle-server/showdown-link", json={"name": name, "code": code}, headers=KEY
    )
    return int(r.status_code)


def misty(league: League) -> dict[str, str]:
    _, token = league.new_invite()
    return league.session("misty", token)


def test_a_name_is_linked_only_once_its_owner_types_the_code(league: League) -> None:
    coach = misty(league)
    code = request_link(league, coach, "Misty Waterflower")
    assert admission(league, "mistywaterflower") == {"admitted": False, "pending": True}

    assert confirm(league, "Misty-Waterflower", code.lower()) == 200
    # Showdown compares ids, so case and punctuation don't matter.
    assert admission(league, "MISTYWATERFLOWER") == {"admitted": True, "pending": False}
    me = league.client.get("/me", headers=coach).json()
    assert me["showdown_userid"] == "mistywaterflower"
    assert me["pending_showdown_link"] is None


def test_claiming_someone_elses_name_gets_nowhere_and_blocks_nobody(league: League) -> None:
    coach = misty(league)
    request_link(league, league.admin(), "Misty")  # zach tries to take misty's name
    # Misty, who owns the name on Showdown, asks too, and confirms with her own code.
    code = request_link(league, coach, "Misty")
    assert confirm(league, "misty", code) == 200
    me = league.client.get("/me", headers=coach).json()
    assert me["showdown_userid"] == "misty"
    assert league.client.get("/me", headers=league.admin()).json()["showdown_userid"] is None


def test_proving_ownership_moves_a_name_from_another_coach(league: League) -> None:
    coach = misty(league)
    assert confirm(league, "ash", request_link(league, league.admin(), "Ash")) == 200
    # Ash's owner is really misty (say zach's link was a mistake): she proves it, and it moves.
    assert confirm(league, "ash", request_link(league, coach, "Ash")) == 200
    assert league.client.get("/me", headers=coach).json()["showdown_userid"] == "ash"
    assert league.client.get("/me", headers=league.admin()).json()["showdown_userid"] is None


def test_a_wrong_or_expired_code_links_nothing(league: League) -> None:
    coach = misty(league)
    code = request_link(league, coach, "Misty")
    assert confirm(league, "misty", "WRONG1") == 422
    assert confirm(league, "brock", code) == 422  # the code is for this name only
    league.clock.advance(timedelta(minutes=31))
    assert confirm(league, "misty", code) == 422
    assert admission(league, "misty") == {"admitted": False, "pending": False}


def test_a_new_request_replaces_the_old_code(league: League) -> None:
    coach = misty(league)
    old = request_link(league, coach, "Misty")
    new = request_link(league, coach, "Misty")
    assert confirm(league, "misty", old) == 422
    assert confirm(league, "misty", new) == 200


def test_turns_away_unknown_and_unlinked_names(league: League) -> None:
    league.admin()  # zach holds a slot but hasn't linked a Showdown name
    for name in ["zach", "randomstranger", "---"]:
        assert admission(league, name) == {"admitted": False, "pending": False}


def test_refuses_to_answer_without_the_shared_key(league: League) -> None:
    url = "/battle-server/admission/zach"
    assert league.client.get(url).status_code == 401
    assert league.client.get(url, headers={"X-WCD-Battle-Server-Key": "wrong"}).status_code == 401
    r = league.client.post("/battle-server/showdown-link", json={"name": "zach", "code": "X"})
    assert r.status_code == 401


def test_rejects_an_empty_or_too_long_showdown_name(league: League) -> None:
    for name in ["!!!", "x" * 19]:
        r = league.client.post("/me/showdown-link", json={"name": name}, headers=league.admin())
        assert r.status_code == 422


def test_link_codes_are_not_stored_in_the_clear(league: League) -> None:
    code = request_link(league, misty(league), "Misty")
    with league.store._engine.connect() as db:
        dump = "\n".join(str(r) for r in db.exec_driver_sql("SELECT * FROM showdown_link_request"))
    assert code not in dump
