"""M1: Every API call checks the session issued at Discord sign-in (decision 11).
Seam: the HTTP API, through TestClient.
"""

from datetime import timedelta

from access_fixtures import League


def test_rejects_a_request_with_no_session(league: League) -> None:
    for method, path in [("get", "/me"), ("get", "/jobs/kinds"), ("post", "/kg/sparql")]:
        r = league.client.request(method, path, json={"query": "SELECT * {}"})
        assert r.status_code == 401, path
        assert r.json()["detail"]["code"] == "signed-out"


def test_health_stays_public(league: League) -> None:
    assert league.client.get("/health").status_code == 200


def test_rejects_an_expired_or_forged_session(league: League) -> None:
    headers = league.admin()
    forged = {"Authorization": "Bearer not-a-real-session"}
    assert league.client.get("/me", headers=forged).status_code == 401

    league.clock.advance(timedelta(days=31))
    assert league.client.get("/me", headers=headers).status_code == 401


def test_accepts_a_valid_session_and_knows_the_coach(league: League) -> None:
    headers = league.admin()
    me = league.client.get("/me", headers=headers).json()
    assert me["discord_username"] == "zach"
    assert [s["label"] for s in me["slots"]] == ["Admin"]


def test_sign_out_ends_the_session(league: League) -> None:
    headers = league.admin()
    assert league.client.post("/auth/sign-out", headers=headers).status_code == 204
    assert league.client.get("/me", headers=headers).status_code == 401


def test_keeps_admin_only_endpoints_for_admins(league: League) -> None:
    admin = league.admin()
    slot = league.client.post(
        f"/admin/leagues/{league.league_id}/slots", json={"label": "Slot 2"}, headers=admin
    ).json()
    token = league.client.post(f"/admin/slots/{slot['id']}/invite", headers=admin).json()["token"]
    coach = league.session("misty", token)

    slots_url = f"/admin/leagues/{league.league_id}/slots"
    assert league.client.get(slots_url, headers=coach).status_code == 403
    assert league.client.post(slots_url, json={"label": "x"}, headers=coach).status_code == 403
    assert league.client.get(slots_url, headers=admin).status_code == 200
