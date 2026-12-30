"""Every migration, on a database with a row in every table, and the finished layout in full.
Seam: `bring_up_to_date`. A new migration is covered without a change here, unless it rewrites
rows that are already there: that needs its own test, and an entry in `REWRITES` if it touches
the rows made here.
"""

from __future__ import annotations

from datetime import UTC, date, datetime
from pathlib import Path
from typing import Any

import pytest
from alembic.config import Config
from alembic.script import ScriptDirectory
from sqlalchemy import Column, Engine, MetaData, Table, create_engine, inspect, select, text

import wcd_api.access.store
import wcd_api.battles.tables
import wcd_api.db
import wcd_api.home
import wcd_api.prep.tables
import wcd_api.schedule.tables
import wcd_api.season.tables
from wcd_api.db import bring_up_to_date, metadata

BEFORE_MIGRATIONS = Path(__file__).parent / "before_migrations.sql"

# By migration, the columns it changes on purpose, as "table.column".
REWRITES: dict[str, set[str]] = {}


def steps() -> list[tuple[str, str]]:
    """Each migration with the one before it, oldest first."""
    config = Config()
    config.set_main_option("script_location", str(Path(wcd_api.db.__file__).parent / "migrations"))
    found = ScriptDirectory.from_config(config).walk_revisions()
    return [
        (s.down_revision, s.revision)
        for s in reversed(list(found))
        if isinstance(s.down_revision, str)
    ]


def empty(path: Path) -> Engine:
    return create_engine(f"sqlite:///{path}")


def layout(engine: Engine) -> dict[str, Any]:
    """Everything the database enforces. Alembic's comparison skips defaults and CHECKs."""
    db = inspect(engine)
    found = {}
    for table in set(db.get_table_names()) - {"alembic_version"}:
        found[table] = {
            "columns": {
                c["name"]: (str(c["type"]), c["nullable"], c["default"])
                for c in db.get_columns(table)
            },
            "primary key": db.get_pk_constraint(table)["constrained_columns"],
            "foreign keys": sorted(
                (
                    k["constrained_columns"],
                    k["referred_table"],
                    k["referred_columns"],
                    str(k["options"]),
                )
                for k in db.get_foreign_keys(table)
            ),
            "unique": sorted(
                (str(u["name"]), u["column_names"]) for u in db.get_unique_constraints(table)
            ),
            "checks": sorted(
                (str(c["name"]), c["sqltext"]) for c in db.get_check_constraints(table)
            ),
            "indexes": sorted(
                (str(i["name"]), i["column_names"], bool(i["unique"]))
                for i in db.get_indexes(table)
            ),
        }
    return found


def sample(column: Column[Any]) -> Any:
    """A value for one column. Foreign keys all point at row 1, so ids are 1 too."""
    kind = column.type.python_type if str(column.type) != "JSON" else list
    samples: dict[type, Any] = {
        int: 1,
        bool: True,
        str: "x",
        bytes: b"x",
        list: ["x"],
        date: date(2026, 1, 5),
        datetime: datetime(2026, 1, 5, 12, tzinfo=UTC),
    }
    return samples[kind]


def tables(engine: Engine) -> list[Table]:
    found = MetaData()
    found.reflect(engine)
    return [t for t in found.sorted_tables if t.name != "alembic_version"]


def fill(engine: Engine) -> None:
    with engine.begin() as db:
        for table in tables(engine):
            db.execute(table.insert().values({c.name: sample(c) for c in table.columns}))


def contents(engine: Engine) -> dict[str, list[dict[str, Any]]]:
    with engine.connect() as db:
        return {t.name: [dict(r) for r in db.execute(select(t)).mappings()] for t in tables(engine)}


@pytest.mark.parametrize("start", ["", BEFORE_MIGRATIONS.read_text()], ids=["new", "live"])
def test_the_finished_layout_is_the_one_in_the_code(tmp_path: Path, start: str) -> None:
    migrated = empty(tmp_path / "migrated.sqlite3")
    raw = migrated.raw_connection()
    raw.driver_connection.executescript(start)  # type: ignore[union-attr]
    raw.close()
    bring_up_to_date(migrated)
    declared = empty(tmp_path / "declared.sqlite3")
    metadata.create_all(declared)

    assert layout(migrated) == layout(declared)


@pytest.mark.parametrize(("before", "revision"), steps())
def test_a_migration_keeps_what_every_table_holds(
    tmp_path: Path, before: str, revision: str
) -> None:
    engine = empty(tmp_path / "wcd.sqlite3")
    bring_up_to_date(engine, before)
    fill(engine)
    old = contents(engine)
    assert all(len(rows) == 1 for rows in old.values())

    bring_up_to_date(engine, revision)

    new = contents(engine)
    rewritten = REWRITES.get(revision, set())
    for table, [row] in old.items():
        assert table in new, f"{revision} removed the {table!r} table"
        assert len(new[table]) == 1, f"{revision} lost or added rows in {table!r}"
        for column, value in row.items():
            if f"{table}.{column}" not in rewritten:
                assert new[table][0].get(column) == value, f"{revision} changed {table}.{column}"
    with engine.connect() as db:
        assert db.execute(text("pragma foreign_key_check")).all() == []


def test_only_the_old_default_weekly_deadline_moves(tmp_path: Path) -> None:
    engine = empty(tmp_path / "wcd.sqlite3")
    bring_up_to_date(engine, "0007")
    fill(engine)
    kept = {2: (6, "20:00"), 3: (2, "23:59")}  # a Sunday at another time, and another day
    with engine.begin() as db:
        db.execute(text("update season set deadline_day = 6, deadline_time = '23:59'"))
        season = next(t for t in tables(engine) if t.name == "season")
        [row] = db.execute(select(season)).mappings()
        for id_, (day, time) in kept.items():
            db.execute(
                season.insert().values(
                    {**row, "id": id_, "deadline_day": day, "deadline_time": time}
                )
            )

    bring_up_to_date(engine)

    with engine.connect() as db:
        found = db.execute(text("select id, deadline_day, deadline_time from season")).all()
    assert {id_: (day, time) for id_, day, time in found} == {1: (3, "23:59"), **kept}
