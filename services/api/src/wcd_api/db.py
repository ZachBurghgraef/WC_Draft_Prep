"""The API's one database: its shared table list, and how an existing copy is brought up to date.

Every table the API keeps is declared on `metadata`. A change to a table needs a migration in
`migrations/versions/` as well (`docs/migrations.md`); a test compares the two.
"""

from __future__ import annotations

from datetime import UTC, datetime
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import DateTime, Engine, MetaData
from sqlalchemy.types import TypeDecorator

metadata = MetaData()


class UtcDateTime(TypeDecorator[datetime]):
    """Timezone-aware UTC datetimes on every backend (SQLite drops the zone otherwise)."""

    impl = DateTime(timezone=True)
    cache_ok = True

    def process_bind_param(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        return value.astimezone(UTC)

    def process_result_value(self, value: datetime | None, dialect: object) -> datetime | None:
        if value is None:
            return None
        return value if value.tzinfo else value.replace(tzinfo=UTC)


def bring_up_to_date(engine: Engine, revision: str = "head") -> None:
    """Run every migration this database hasn't had, keeping what's in it. Safe to call on an empty
    database, on one from before migrations existed, and again on one that's already current.

    All or nothing: a migration that fails leaves the database as it was."""
    config = Config()
    config.set_main_option("script_location", str(Path(__file__).parent / "migrations"))
    with engine.connect() as db:
        if engine.dialect.name == "sqlite":
            # Python's driver doesn't open a transaction for CREATE or ALTER on its own. IMMEDIATE
            # also makes a second process starting at the same moment wait for this one.
            db.exec_driver_sql("BEGIN IMMEDIATE")
        config.attributes["connection"] = db
        command.upgrade(config, revision)
        db.commit()
