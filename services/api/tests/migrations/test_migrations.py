"""Schema changes reach a database that already has a League in it, without losing anything.
Seam: `bring_up_to_date`, on databases in the states a server can be in.
"""

from __future__ import annotations

import sqlite3
import subprocess
import sys
from pathlib import Path

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import Engine, create_engine, inspect, text

import wcd_api.access.store
import wcd_api.battles.tables
import wcd_api.home
import wcd_api.prep.tables
import wcd_api.schedule.tables
import wcd_api.season.tables  # noqa: F401 - these declare their tables
from wcd_api.db import bring_up_to_date, metadata

BEFORE_MIGRATIONS = Path(__file__).parent / "before_migrations.sql"


def database(tmp_path: Path, script: str = "") -> Engine:
    path = tmp_path / "wcd.sqlite3"
    with sqlite3.connect(path) as db:
        db.executescript(script)
    return create_engine(f"sqlite:///{path}")


def dump(engine: Engine) -> list[str]:
    db = sqlite3.connect(str(engine.url.database))
    try:
        return list(db.iterdump())
    finally:
        db.close()


def rows(engine: Engine) -> set[str]:
    return {line for line in dump(engine) if line.startswith("INSERT")}


def test_the_migrations_build_exactly_the_tables_the_code_uses(tmp_path: Path) -> None:
    """Fails when a table changes without a migration (docs/migrations.md)."""
    engine = database(tmp_path)
    bring_up_to_date(engine)
    with engine.connect() as db:
        assert compare_metadata(MigrationContext.configure(db), metadata) == []


def test_the_live_database_gains_the_new_tables_and_keeps_every_row(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    before = rows(engine)
    assert any("Zach" in row for row in before)

    bring_up_to_date(engine)

    assert before <= rows(engine)
    assert "season" in inspect(engine).get_table_names()
    with engine.connect() as db:
        assert compare_metadata(MigrationContext.configure(db), metadata) == []


def test_a_draft_from_before_keeps_its_seasons_roster_size(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    bring_up_to_date(engine, "0011")
    with engine.begin() as db:
        league = db.execute(text("select min(id) from league")).scalar_one()
        for season, size in ((1, 8), (2, 6)):
            db.execute(
                text(
                    "insert into season (id, league_id, name, created_at, format_id, roster_size,"
                    " point_budget, pick_timer_seconds, tera_captains, tera_budget, battle_bans,"
                    " deadline_day, deadline_time, deadline_zone, tier_list_source)"
                    " values (:id, :league, 'S', '2026-01-01', 'gen9', :size, 90, 300, 2, 28,"
                    " '[]', 3, '23:59', 'UTC', '')"
                ),
                {"id": season, "league": league, "size": size},
            )
            db.execute(
                text("insert into pool (id, season_id, name) values (:p, :s, 'A')"),
                {"p": season + 10, "s": season},
            )
            db.execute(
                text("insert into draft (pool_id, status, version) values (:p, 'done', 5)"),
                {"p": season + 10},
            )

    bring_up_to_date(engine)

    with engine.connect() as db:
        kept = db.execute(text("select pool_id, status, version, roster_size from draft")).all()
    assert [tuple(r) for r in kept] == [(11, "done", 5, 8), (12, "done", 5, 6)]


def test_a_trade_from_before_still_counts_from_when_it_was_made(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    bring_up_to_date(engine, "0013")
    with engine.begin() as db:
        db.execute(
            text(
                "insert into free_agent_trade (pool_id, slot_id, dropped, added, points, at)"
                " values (1, 1, 'mon1', 'mon9', 1, '2026-12-25 12:00:00')"
            )
        )

    bring_up_to_date(engine)

    with engine.connect() as db:
        [kept] = db.execute(text("select at, starts_at from free_agent_trade"))
    assert tuple(kept) == ("2026-12-25 12:00:00", "2026-12-25 12:00:00")


def test_a_captain_on_the_way_out_stays_one_until_the_trade_starts(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    bring_up_to_date(engine, "0014")
    with engine.begin() as db:
        for dropped, captain, starts in (
            ("mon1", 1, "2020-01-01 00:00:00"),
            ("mon2", 0, "2999-01-01 00:00:00"),
            ("mon3", 1, "2999-01-01 00:00:00"),
        ):
            db.execute(
                text(
                    "insert into free_agent_trade"
                    " (pool_id, slot_id, dropped, added, points, dropped_captain, at, starts_at)"
                    " values (1, 1, :dropped, 'mon9', 1, :captain, '2019-12-31', :starts)"
                ),
                {"dropped": dropped, "captain": captain, "starts": starts},
            )

    bring_up_to_date(engine)

    with engine.connect() as db:
        kept = db.execute(text("select dropped, added, by_trade, starts_at from captain_change"))
        assert [tuple(r) for r in kept] == [("mon3", None, 1, "2999-01-01 00:00:00")]


def test_a_second_start_changes_nothing(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    bring_up_to_date(engine)
    before = dump(engine)
    bring_up_to_date(engine)
    assert dump(engine) == before


def test_a_database_it_does_not_recognize_is_left_alone(tmp_path: Path) -> None:
    old = BEFORE_MIGRATIONS.read_text().replace("discord_id_hash", "discord_id")
    engine = database(tmp_path, old)
    before = dump(engine)
    with pytest.raises(RuntimeError, match="'coach' table has different columns"):
        bring_up_to_date(engine)
    assert dump(engine) == before


def test_a_migration_that_fails_part_way_is_undone(tmp_path: Path) -> None:
    # The second migration creates `season` first, then trips over a table that's in the way.
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    with engine.begin() as db:
        db.execute(text("create table tera_captain (id integer)"))
    before = dump(engine)
    with pytest.raises(Exception, match="tera_captain"):
        bring_up_to_date(engine)
    assert dump(engine) == before


def test_two_processes_starting_together_both_succeed(tmp_path: Path) -> None:
    engine = database(tmp_path, BEFORE_MIGRATIONS.read_text())
    start = (
        "import sys; from sqlalchemy import create_engine; from wcd_api.db import bring_up_to_date;"
        "bring_up_to_date(create_engine(sys.argv[1]))"
    )
    both = [subprocess.Popen([sys.executable, "-c", start, str(engine.url)]) for _ in range(2)]
    assert [p.wait(30) for p in both] == [0, 0]
    assert "season" in inspect(engine).get_table_names()
