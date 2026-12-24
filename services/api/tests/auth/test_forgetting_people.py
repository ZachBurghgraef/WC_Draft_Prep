"""ADR 0013: keep as little about people as possible, and be able to delete all of it.
Seams: the HTTP API, and the rows it leaves in the database.
"""

from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from access_fixtures import BATTLE_SERVER_KEY, League
from sqlalchemy import create_engine, text

from wcd_api import main
from wcd_api.access import routes
from wcd_api.access.store import AccessError, AccessStore, DiscordIdentity
from wcd_api.dev.fake_discord import user_for


def dump(league: League) -> str:
    """Every value in the database, as text."""
    with league.engine.connect() as db:
        tables = db.execute(text("select name from sqlite_master where type = 'table'")).scalars()
        return "\n".join(
            str(tuple(r)) for t in tables for r in db.execute(text(f"select * from {t}"))
        )


def count(league: League, table: str) -> int:
    with league.engine.connect() as db:
        return int(db.execute(text(f"select count(*) from {table}")).scalar_one())


def link_showdown(league: League, headers: dict[str, str], name: str) -> None:
    code = league.client.post("/me/showdown-link", json={"name": name}, headers=headers).json()
    r = league.client.post(
        "/battle-server/showdown-link",
        json={"name": name, "code": code["code"]},
        headers={"X-WCD-Battle-Server-Key": BATTLE_SERVER_KEY},
    )
    assert r.status_code == 200


def test_the_database_never_holds_a_discord_id(league: League) -> None:
    league.admin()
    assert "zach" in dump(league)  # names stay readable (Zach, 2026-12-23)
    assert user_for("zach").id not in dump(league)


def test_the_same_person_is_recognized_only_with_the_same_key(league: League) -> None:
    league.admin()
    assert league.sign_in("zach")[0] == 200
    other = AccessStore(league.engine, id_key="another-key", clock=league.clock)
    main.app.dependency_overrides[routes.get_store] = lambda: other
    status, body = league.sign_in("zach")
    assert (status, body["detail"]["code"]) == (403, "needs-invite")  # type: ignore[index]


def test_an_empty_key_is_refused() -> None:
    with pytest.raises(ValueError, match="id_key"):
        AccessStore(create_engine("sqlite://"), id_key="")


def test_an_admin_removes_a_coach_and_nothing_about_them_is_left(league: League) -> None:
    slot, invite = league.new_invite()
    misty = league.session("misty", invite)
    link_showdown(league, misty, "Misty Waterflower")
    league.client.post("/me/showdown-link", json={"name": "mistyalt"}, headers=misty)

    url = f"/admin/slots/{slot}/coach"
    assert league.client.delete(url, headers=misty).status_code == 403
    assert league.client.delete(url, headers=league.admin()).status_code == 204

    assert league.client.get("/me", headers=misty).status_code == 401
    assert "misty" not in dump(league)
    assert league.store.admission("Misty Waterflower") == "refused"
    # The slot is open again, and the same person can come back through a new invite.
    fresh = league.client.post(f"/admin/slots/{slot}/invite", headers=league.admin()).json()
    assert league.sign_in("misty", fresh["token"])[0] == 200


def test_a_coach_in_two_leagues_keeps_the_account_until_the_last_slot_goes(league: League) -> None:
    slot, invite = league.new_invite()
    misty = league.session("misty", invite)
    _, other_admin_slot = league.store.create_league("Other League")
    league.sign_in("misty", league.store.create_invite(other_admin_slot).token)

    league.client.delete(f"/admin/slots/{slot}/coach", headers=league.admin())
    slots = league.client.get("/me", headers=misty).json()["slots"]
    assert [s["league_name"] for s in slots] == ["Other League"]


def test_a_coach_deletes_their_own_account(league: League) -> None:
    misty = league.session("misty", league.new_invite()[1])
    assert league.client.delete("/me", headers=misty).status_code == 204
    assert league.client.get("/me", headers=misty).status_code == 401
    assert "misty" not in dump(league)


def test_the_only_admin_cannot_be_removed(league: League) -> None:
    admin = league.admin()
    for r in (
        league.client.delete("/me", headers=admin),
        league.client.delete(f"/admin/slots/{league.admin_slot_id}/coach", headers=admin),
    ):
        assert r.status_code == 409
        assert r.json()["detail"]["code"] == "last-admin"
    assert league.client.get("/me", headers=admin).status_code == 200


def test_expired_records_are_deleted(league: League) -> None:
    misty = league.session("misty", league.new_invite()[1])
    league.client.post("/me/showdown-link", json={"name": "misty"}, headers=misty)

    league.store.purge_expired()
    assert (count(league, "session"), count(league, "showdown_link_request")) == (2, 1)

    league.clock.advance(timedelta(days=8))
    league.store.purge_expired()
    assert (count(league, "session"), count(league, "showdown_link_request")) == (2, 0)
    assert count(league, "invite") == 2  # a used link can still say it was used

    league.clock.advance(timedelta(days=30))
    league.store.purge_expired()
    assert (count(league, "session"), count(league, "invite"), count(league, "coach")) == (0, 0, 2)


def test_two_admins_leaving_at_the_same_moment_leave_one_behind(league: League) -> None:
    store = league.store
    for n in range(10):
        league_id, first = store.create_league(f"League {n}")
        second = store.create_slot(league_id, "Second admin", is_admin=True).id
        coaches = [
            store.sign_in(
                DiscordIdentity(f"{n}-{slot}", "admin", "Admin"), store.create_invite(slot).token
            ).coach.id
            for slot in (first, second)
        ]
        both_ready = Barrier(2)

        def leave(
            step: Callable[[int], None], target: int, ready: Barrier = both_ready
        ) -> str | None:
            ready.wait()
            try:
                step(target)
            except AccessError as err:
                return err.code
            return None

        # One is removed by an Admin while the other deletes their own account.
        with ThreadPoolExecutor(2) as pool:
            removed = pool.submit(leave, store.remove_from_slot, first)
            deleted = pool.submit(leave, store.delete_account, coaches[1])
        assert {removed.result(), deleted.result()} == {None, "last-admin"}
        assert sum(s.coach_id is not None for s in store.slots_in(league_id)) == 1
