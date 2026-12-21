"""M1/M3: the Battle Server's roster login filter asks the API whether a Showdown user may log
in (ADR 0007). Only a Showdown username linked to a Coach who holds a Coach Slot is admitted.
Seam: the HTTP API, called with the Battle Server's shared key.
"""

from access_fixtures import BATTLE_SERVER_KEY, League

KEY = {"X-WCD-Battle-Server-Key": BATTLE_SERVER_KEY}


def admitted(league: League, name: str) -> bool:
    r = league.client.get(f"/battle-server/admission/{name}", headers=KEY)
    assert r.status_code == 200
    return bool(r.json()["admitted"])


def test_admits_a_slot_holders_linked_showdown_username(league: League) -> None:
    _, token = league.new_invite()
    misty = league.session("misty", token)
    r = league.client.put(
        "/me/showdown-username", json={"name": "Misty Waterflower"}, headers=misty
    )
    assert r.json()["showdown_userid"] == "mistywaterflower"
    # Showdown compares ids, so case and punctuation don't matter.
    assert admitted(league, "misty-waterflower")
    assert admitted(league, "MISTYWATERFLOWER")


def test_turns_away_unknown_and_unlinked_names(league: League) -> None:
    league.admin()  # zach holds a slot but hasn't linked a Showdown name
    assert not admitted(league, "zach")
    assert not admitted(league, "randomstranger")
    assert not admitted(league, "---")


def test_refuses_to_answer_without_the_shared_key(league: League) -> None:
    url = "/battle-server/admission/zach"
    assert league.client.get(url).status_code == 401
    assert league.client.get(url, headers={"X-WCD-Battle-Server-Key": "wrong"}).status_code == 401


def test_a_showdown_username_belongs_to_one_coach(league: League) -> None:
    _, token = league.new_invite()
    misty = league.session("misty", token)
    league.client.put("/me/showdown-username", json={"name": "Ash"}, headers=league.admin())
    r = league.client.put("/me/showdown-username", json={"name": "a.s.h"}, headers=misty)
    assert r.status_code == 409
    assert r.json()["detail"]["code"] == "showdown-name-taken"


def test_rejects_an_empty_or_too_long_showdown_name(league: League) -> None:
    for name in ["!!!", "x" * 19]:
        r = league.client.put("/me/showdown-username", json={"name": name}, headers=league.admin())
        assert r.status_code == 422
