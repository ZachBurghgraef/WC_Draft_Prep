"""M1: Invite Links tied to a Coach Slot are the only way to create an account (ADR 0007).
A Coach opens one, signs in with Discord, and that claims the slot. Seam: the HTTP API.
"""

from datetime import timedelta

from access_fixtures import League


def test_first_admin_comes_from_the_league_setup_invite(league: League) -> None:
    status, body = league.sign_in("zach", league.store.create_invite(league.admin_slot_id).token)
    assert status == 200
    assert body["claimed_slot"]["is_admin"] is True  # type: ignore[index]


def test_an_invite_link_creates_an_account_and_claims_its_slot(league: League) -> None:
    slot_id, token = league.new_invite()
    assert league.client.get(f"/invites/{token}").json()["status"] == "valid"

    status, body = league.sign_in("misty", token)
    assert status == 200
    assert body["claimed_slot"]["id"] == slot_id  # type: ignore[index]
    slots = league.client.get(
        f"/admin/leagues/{league.league_id}/slots", headers=league.admin()
    ).json()
    assert {s["label"]: s["coach_name"] for s in slots} == {"Admin": "zach", "Slot 2": "misty"}


def test_no_account_without_an_invite(league: League) -> None:
    status, body = league.sign_in("stranger")
    assert status == 403
    assert body["detail"]["code"] == "needs-invite"  # type: ignore[index]


def test_an_existing_coach_signs_in_without_an_invite(league: League) -> None:
    _, token = league.new_invite()
    league.session("misty", token)
    status, _ = league.sign_in("misty")
    assert status == 200


def test_an_invite_link_works_once(league: League) -> None:
    _, token = league.new_invite()
    league.session("misty", token)
    status, body = league.sign_in("brock", token)
    assert status == 403
    assert body["detail"]["code"] == "invite-used"  # type: ignore[index]
    assert league.client.get(f"/invites/{token}").json()["status"] == "used"


def test_refuses_an_expired_invite(league: League) -> None:
    _, token = league.new_invite()
    league.clock.advance(timedelta(days=8))
    status, body = league.sign_in("misty", token)
    assert body["detail"]["code"] == "invite-expired"  # type: ignore[index]
    assert status == 403


def test_a_new_invite_revokes_the_old_one_and_revoking_works(league: League) -> None:
    slot_id, old = league.new_invite()
    admin = league.admin()
    new = league.client.post(f"/admin/slots/{slot_id}/invite", headers=admin).json()["token"]
    assert league.client.get(f"/invites/{old}").json()["status"] == "revoked"
    league.client.delete(f"/admin/slots/{slot_id}/invite", headers=admin)
    assert league.client.get(f"/invites/{new}").json()["status"] == "revoked"


def test_unknown_invite_is_not_found(league: League) -> None:
    assert league.client.get("/invites/nope").status_code == 404
    assert league.sign_in("misty", "nope")[0] == 403


def test_a_claimed_slot_gets_no_new_invite(league: League) -> None:
    slot_id, token = league.new_invite()
    league.session("misty", token)
    r = league.client.post(f"/admin/slots/{slot_id}/invite", headers=league.admin())
    assert r.status_code == 409


def test_one_slot_per_discord_account_per_league(league: League) -> None:
    _, first = league.new_invite("Slot 2")
    _, second = league.new_invite("Slot 3")
    league.session("misty", first)
    status, body = league.sign_in("misty", second)
    assert status == 403
    assert body["detail"]["code"] == "already-in-league"  # type: ignore[index]
    # The refused claim leaves the second invite usable by someone else.
    assert league.sign_in("brock", second)[0] == 200


def test_discord_refusal_is_reported(league: League) -> None:
    r = league.client.post(
        "/auth/discord", json={"code": "bad", "redirect_uri": "http://evil.example/cb"}
    )
    assert r.status_code == 403
    assert r.json()["detail"]["code"] == "discord-refused"


def test_invite_tokens_are_not_stored_in_the_clear(league: League) -> None:
    _, token = league.new_invite()
    with league.store._engine.connect() as db:
        dump = "\n".join(str(row) for row in db.exec_driver_sql("SELECT * FROM invite"))
    assert token not in dump
