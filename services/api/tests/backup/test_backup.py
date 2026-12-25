"""ADR 0014: encrypted copies of the league's database, and putting one back.
Seams: the `wcd_api.backup` commands, a stand-in storage bucket, and the HTTP API afterwards.
"""

import contextlib
import sqlite3
from collections.abc import Callable, Iterator
from dataclasses import replace
from datetime import timedelta
from pathlib import Path

import httpx
import pyrage
import pytest
from access_fixtures import League
from fastapi.testclient import TestClient
from pyrage import x25519
from sqlalchemy import text

from wcd_api import backup
from wcd_api.backup import BackupError, Backups, Settings
from wcd_api.db import bring_up_to_date
from wcd_api.dev import fake_bucket

WRITE_URL = "http://bucket.test/p/write-only/o/"
KEY = x25519.Identity.generate()
BEFORE_MIGRATIONS = Path(__file__).parents[1] / "migrations" / "before_migrations.sql"


@pytest.fixture(autouse=True)
def bucket(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    client = TestClient(fake_bucket.app, base_url="http://bucket.test")
    monkeypatch.setattr(httpx, "put", client.put)
    monkeypatch.setattr(httpx, "get", client.get)
    fake_bucket.copies.clear()
    yield
    fake_bucket.copies.clear()


@pytest.fixture
def settings(league: League) -> Settings:
    return Settings(database_path(league), "test-id-key", WRITE_URL, str(KEY.to_public()))


def database_path(league: League) -> Path:
    assert league.engine.url.database
    return Path(league.engine.url.database)


def newest() -> str:
    return f"http://bucket.test/owner/{sorted(fake_bucket.copies)[-1]}"


def opened(sealed: bytes) -> str:
    db = sqlite3.connect(":memory:")
    db.deserialize(pyrage.decrypt(sealed, [KEY]))
    return "\n".join(db.iterdump())


def answer(word: str) -> Callable[[str], str]:
    return lambda _: word


def lose_the_server(league: League, settings: Settings) -> None:
    league.engine.dispose()
    settings.database.unlink()


# --- What a copy holds ---------------------------------------------------------------------------


def test_a_copy_can_only_be_read_with_the_private_key(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings).check()
    (sealed,) = fake_bucket.copies.values()
    assert b"zach" not in sealed
    assert b"SQLite" not in sealed
    with pytest.raises(BackupError, match="doesn't open"):
        backup.open_copy(sealed, str(x25519.Identity.generate()), "test-id-key")
    assert "zach" in opened(sealed)


def test_a_copy_leaves_out_the_id_key_sessions_and_invites(
    league: League, settings: Settings
) -> None:
    league.new_invite()
    with league.engine.connect() as db:
        tokens = [
            *db.execute(text("select token_hash from session")).scalars(),
            *db.execute(text("select token_hash from invite")).scalars(),
        ]
    assert len(tokens) == 3
    Backups(settings).check()
    data = pyrage.decrypt(next(iter(fake_bucket.copies.values())), [KEY])
    # Raw bytes, because SQLite leaves deleted rows in the file until it's compacted.
    for secret in ("test-id-key", *tokens):
        assert secret.encode() not in data


def test_a_table_added_later_is_copied(league: League, settings: Settings) -> None:
    league.admin()
    with league.engine.begin() as db:
        db.execute(text("create table draft_pick (species text)"))
        db.execute(text("insert into draft_pick values ('garchomp')"))
    Backups(settings).check()
    assert "garchomp" in opened(fake_bucket.copies.popitem()[1])


# --- When a copy is made -------------------------------------------------------------------------


def test_a_copy_is_sent_on_a_change_and_once_a_day(league: League, settings: Settings) -> None:
    backups = Backups(settings, clock=league.clock)
    assert not backups.check()  # an empty server must not bury the good copies
    league.admin()
    assert backups.check()
    assert not backups.check()
    league.sign_in("zach")  # a new session isn't in the copy, so it's no reason for another
    assert not backups.check()
    league.session("misty", league.new_invite()[1])
    assert backups.check()
    league.clock.advance(timedelta(hours=23))
    assert not backups.check()
    league.clock.advance(timedelta(hours=1))
    assert backups.check()
    assert len(fake_bucket.copies) == 3


def test_a_deleted_account_is_missing_from_the_next_copy(
    league: League, settings: Settings
) -> None:
    misty = league.session("misty", league.new_invite()[1])
    backups = Backups(settings, clock=league.clock)
    backups.check()
    assert "misty" in opened(fake_bucket.copies.popitem()[1])
    league.client.delete("/me", headers=misty)
    assert backups.check()
    data = pyrage.decrypt(fake_bucket.copies.popitem()[1], [KEY])
    assert b"misty" not in data


def test_a_failed_copy_is_reported_without_the_address_and_tried_again(
    league: League,
    settings: Settings,
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    caplog: pytest.LogCaptureFixture,
) -> None:
    league.admin()
    monkeypatch.setattr(backup, "HEALTH_FILE", tmp_path / "ok")
    working_put = httpx.put
    monkeypatch.setattr(httpx, "put", lambda *_a, **_k: httpx.Response(404))
    health = []

    class Stop(Exception):
        pass

    def sleep(_: float) -> None:
        health.append((tmp_path / "ok").exists())
        monkeypatch.setattr(httpx, "put", working_put)  # the storage comes back
        if len(health) == 2:
            raise Stop

    with pytest.raises(Stop):
        backup.run(settings, sleep=sleep)
    assert health == [False, True]
    assert len(fake_bucket.copies) == 1
    assert "HTTP 404" in caplog.text
    assert "write-only" not in caplog.text


# --- Putting one back ----------------------------------------------------------------------------


def test_after_losing_the_server_coaches_are_recognized_again(
    league: League, settings: Settings
) -> None:
    slot, invite = league.new_invite()
    old_session = league.session("misty", invite)
    before = [(s.label, s.coach_name) for s in league.store.slots_in(league.league_id)]
    Backups(settings).check()
    lose_the_server(league, settings)

    backup.restore(settings, newest(), str(KEY))

    assert [(s.label, s.coach_name) for s in league.store.slots_in(league.league_id)] == before
    assert league.client.get("/me", headers=old_session).status_code == 401
    status, body = league.sign_in("misty")  # no invite
    assert status == 200
    assert [s["id"] for s in body["coach"]["slots"]] == [slot]  # type: ignore[index]
    assert sorted(p.name for p in settings.database.parent.iterdir()) == ["wcd.sqlite3"]


def test_checking_a_copy_changes_nothing(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings).check()
    league.session("misty", league.new_invite()[1])
    before = settings.database.read_bytes()
    backup.restore(settings, newest(), str(KEY), check_only=True)
    assert settings.database.read_bytes() == before
    assert len(fake_bucket.copies) == 1


@pytest.mark.parametrize(("word", "status"), [("delete", 403), ("keep", 200)])
def test_someone_who_left_after_the_copy_stays_deleted_unless_kept(
    league: League, settings: Settings, word: str, status: int
) -> None:
    misty = league.session("misty", league.new_invite()[1])
    Backups(settings).check()
    source = newest()
    league.client.delete("/me", headers=misty)
    backup.restore(settings, source, str(KEY), ask=answer(word))
    league.engine.dispose()
    assert league.sign_in("misty")[0] == status
    assert (b"misty" in settings.database.read_bytes()) == (word == "keep")


def test_a_copy_from_before_a_migration_can_be_put_back(
    league: League, settings: Settings, tmp_path: Path
) -> None:
    old = tmp_path / "old" / "wcd.sqlite3"
    old.parent.mkdir()
    with contextlib.closing(sqlite3.connect(old)) as db:
        db.executescript(BEFORE_MIGRATIONS.read_text())
        db.executescript("""
            insert into coach values (2, 'x', 'misty', 'Misty', null, '2026-12-24 18:05:00');
            insert into coach_slot values (2, 1, 'Slot 2', 0, 2, '2026-12-24 18:05:00');
        """)
    Backups(replace(settings, database=old)).check()
    source = newest()
    league.admin()

    backup.restore(settings, source, str(KEY), ask=answer("delete"))

    league.engine.dispose()
    bring_up_to_date(league.engine)  # what the API does when it starts
    slots = [(s.label, s.coach_name) for s in league.store.slots_in(1)]
    assert slots == [("Admin", "Zach"), ("Slot 2", None)]
    assert b"misty" not in settings.database.read_bytes()


def test_what_was_on_the_server_is_saved_first(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings, clock=league.clock).check()
    source = newest()
    league.session("misty", league.new_invite()[1])
    backup.restore(settings, source, str(KEY))
    assert len(fake_bucket.copies) == 2
    assert sum("misty" in opened(c) for c in fake_bucket.copies.values()) == 1

    before = settings.database.read_bytes()
    off = Settings(settings.database, settings.id_key, "", "")
    with pytest.raises(BackupError, match="can't be saved first"):
        backup.restore(off, source, str(KEY))
    assert settings.database.read_bytes() == before


def test_a_copy_made_with_another_id_key_is_refused(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings).check()
    before = settings.database.read_bytes()
    other = Settings(settings.database, "another-key", WRITE_URL, settings.public_key)
    with pytest.raises(BackupError, match="different WCD_ID_KEY"):
        backup.restore(other, newest(), str(KEY))
    assert settings.database.read_bytes() == before


def test_a_damaged_copy_is_refused(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings).check()
    name = next(iter(fake_bucket.copies))
    fake_bucket.copies[name] = fake_bucket.copies[name][:-50]
    before = settings.database.read_bytes()
    with pytest.raises(BackupError, match="damaged"):
        backup.restore(settings, newest(), str(KEY))
    assert settings.database.read_bytes() == before


def test_a_corrupt_live_database_can_be_replaced(league: League, settings: Settings) -> None:
    league.admin()
    Backups(settings).check()
    league.engine.dispose()
    settings.database.write_bytes(b"not a database" * 1000)
    backup.restore(settings, newest(), str(KEY))
    assert league.sign_in("zach")[0] == 200


# --- Settings ------------------------------------------------------------------------------------


@pytest.mark.parametrize(
    "extra",
    [
        {"WCD_BACKUP_URL": WRITE_URL},  # would send readable copies if it were allowed
        {"WCD_BACKUP_URL": WRITE_URL, "WCD_BACKUP_PUBLIC_KEY": str(KEY)},  # the private one
        {"WCD_DATABASE_URL": "postgresql+psycopg://db/wcd"},
        {"WCD_ID_KEY": ""},
    ],
)
def test_wrong_settings_stop_it(extra: dict[str, str]) -> None:
    env = {"WCD_DATABASE_URL": "sqlite:////x/wcd.sqlite3", "WCD_ID_KEY": "k"} | extra
    with pytest.raises(BackupError) as err:
        Settings.from_env(env)
    assert str(KEY) not in str(err.value)
