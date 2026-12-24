"""ADR 0011: only a network a signed-in Coach opened the Battle Server from may reach it.
Seam: the HTTP API, called the way Caddy calls it (it sets X-WCD-Client-IP).
"""

import time
from datetime import timedelta
from pathlib import Path

import pytest
from access_fixtures import League
from fastapi.testclient import TestClient
from sqlalchemy import select

from wcd_api import main
from wcd_api.access.store import SESSION_LIFETIME, battle_tickets

HOME = "8.8.8.8"
STRANGER = "1.1.1.1"


def gate(league: League, ip: str | None) -> int:
    headers = {} if ip is None else {"X-WCD-Client-IP": ip}
    return int(league.client.get("/battle-server/gate", headers=headers).status_code)


def ticket(league: League, session: dict[str, str]) -> str:
    r = league.client.post("/me/battle-ticket", headers=session)
    assert r.status_code == 201
    return str(r.json()["ticket"])


def open_from(league: League, ticket: str, ip: str) -> tuple[int, str | None]:
    r = league.client.get(
        f"/battle-pass/{ticket}", headers={"X-WCD-Client-IP": ip}, follow_redirects=False
    )
    return r.status_code, r.headers.get("location")


def test_a_stranger_is_refused(league: League) -> None:
    assert gate(league, STRANGER) == 403
    assert gate(league, None) == 403
    assert league.client.post("/me/battle-ticket").status_code == 401
    assert open_from(league, "made-up", STRANGER)[0] == 404
    assert gate(league, STRANGER) == 403


def test_a_coach_is_let_in_from_their_network_only(
    league: League, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = "https://play.pokemonshowdown.com/~~league.example:443"
    monkeypatch.setenv("WCD_SHOWDOWN_CLIENT_URL", client)
    assert open_from(league, ticket(league, league.admin()), HOME) == (303, client)
    assert gate(league, HOME) == 204
    assert gate(league, STRANGER) == 403


def test_a_ticket_works_once_and_for_a_minute(league: League) -> None:
    used = ticket(league, league.admin())
    assert open_from(league, used, HOME)[0] == 303
    assert open_from(league, used, STRANGER)[0] == 404

    late = ticket(league, league.admin())
    league.clock.advance(timedelta(minutes=2))
    assert open_from(league, late, STRANGER)[0] == 404
    assert gate(league, STRANGER) == 403


def test_the_pass_ends_after_12_hours_or_at_sign_out(league: League) -> None:
    session = league.admin()
    open_from(league, ticket(league, session), HOME)
    league.clock.advance(timedelta(hours=11))
    assert gate(league, HOME) == 204
    league.clock.advance(timedelta(hours=2))
    assert gate(league, HOME) == 403

    open_from(league, ticket(league, session), HOME)
    unused = ticket(league, session)
    assert gate(league, HOME) == 204
    league.client.post("/auth/sign-out", headers=session)
    assert gate(league, HOME) == 403
    assert open_from(league, unused, HOME)[0] == 404


def test_an_ipv6_pass_covers_the_household_not_the_neighbours(league: League) -> None:
    open_from(league, ticket(league, league.admin()), "2600:1700:1:2::aaaa")
    assert gate(league, "2600:1700:1:2:9999::1") == 204
    assert gate(league, "2600:1700:1:3::aaaa") == 403


@pytest.mark.parametrize("ip", ["172.18.0.1", "127.0.0.1", "::ffff:10.0.0.1", "nonsense", ""])
def test_a_hidden_address_never_gets_a_pass(league: League, ip: str) -> None:
    """If Docker or a proxy hides the real client, one pass would let every stranger in."""
    status, location = open_from(league, ticket(league, league.admin()), ip)
    assert (status, location) == (303, "http://localhost:3000/battle?problem=hidden-address")
    assert gate(league, ip) == 403


def test_a_coachs_address_is_never_written_down(league: League, tmp_path: Path) -> None:
    open_from(league, ticket(league, league.admin()), HOME)
    assert gate(league, HOME) == 204
    for file in tmp_path.iterdir():
        assert HOME.encode() not in file.read_bytes(), file.name
    assert HOME not in repr(vars(league.store._passes))


def test_expired_passes_and_tickets_are_deleted_on_a_timer(
    league: League, monkeypatch: pytest.MonkeyPatch
) -> None:
    open_from(league, ticket(league, league.admin()), HOME)
    ticket(league, league.admin())
    league.store.purge_expired()
    assert gate(league, HOME) == 204

    league.clock.advance(timedelta(hours=12))
    monkeypatch.setattr(main, "get_store", lambda: league.store)
    with TestClient(main.app):  # starting the API runs the timer's first round
        deadline = time.monotonic() + 5
        while league.store._passes._expiry and time.monotonic() < deadline:
            time.sleep(0.01)
    assert not league.store._passes._expiry
    with league.store._engine.connect() as db:
        assert db.execute(select(battle_tickets)).all() == []


@pytest.mark.parametrize("how", ["removed", "deleted", "expired"])
def test_a_pass_ends_with_its_session_and_nobody_inherits_it(league: League, how: str) -> None:
    """The database may give a deleted session's id to the next one, which must start afresh."""
    zach = league.admin()
    slot, invite = league.new_invite()
    misty = league.session("misty", invite)
    if how == "expired":
        league.clock.advance(SESSION_LIFETIME - timedelta(hours=1))
        zach = league.session("zach")
    open_from(league, ticket(league, misty), HOME)
    unused = ticket(league, misty)
    assert gate(league, HOME) == 204

    if how == "removed":
        r = league.client.delete(f"/admin/slots/{slot}/coach", headers=zach)
        assert r.status_code == 204
    elif how == "deleted":
        assert league.client.delete("/me", headers=misty).status_code == 204
    else:
        league.clock.advance(timedelta(hours=1))
        league.store.purge_expired()
    assert gate(league, HOME) == 403

    for _ in range(3):  # at least one of these reuses the old id
        league.session("zach")
    assert gate(league, HOME) == 403
    assert open_from(league, unused, HOME)[0] == 404


def test_the_api_does_not_publish_its_endpoint_list(league: League) -> None:
    for path in ("/docs", "/redoc", "/openapi.json"):
        assert league.client.get(path).status_code == 404
