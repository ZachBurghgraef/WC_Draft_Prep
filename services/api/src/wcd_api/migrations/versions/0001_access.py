"""League access tables, as they were when migrations began.

The live database already had them, so each table is created only if it's missing. A table that
exists with other columns comes from a version we can't convert, so the migration stops there.
"""

import sqlalchemy as sa
from alembic import op

revision = "0001"
down_revision = None

WHEN = sa.DateTime(timezone=True)


def tables() -> list[sa.Table]:
    m = sa.MetaData()
    return [
        sa.Table(
            "league",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("name", sa.String(100), nullable=False),
            sa.Column("created_at", WHEN, nullable=False),
        ),
        sa.Table(
            "coach",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("discord_id_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("discord_username", sa.String(64), nullable=False),
            sa.Column("display_name", sa.String(64), nullable=False),
            sa.Column("showdown_userid", sa.String(18), unique=True),
            sa.Column("created_at", WHEN, nullable=False),
        ),
        sa.Table(
            "coach_slot",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("league_id", sa.ForeignKey("league.id"), nullable=False),
            sa.Column("label", sa.String(64), nullable=False),
            sa.Column("is_admin", sa.Boolean, nullable=False),
            sa.Column("coach_id", sa.ForeignKey("coach.id")),
            sa.Column("claimed_at", WHEN),
            sa.UniqueConstraint("league_id", "coach_id", name="one_slot_per_coach_per_league"),
        ),
        sa.Table(
            "invite",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("slot_id", sa.ForeignKey("coach_slot.id"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("created_at", WHEN, nullable=False),
            sa.Column("expires_at", WHEN, nullable=False),
            sa.Column("used_at", WHEN),
            sa.Column("revoked_at", WHEN),
        ),
        sa.Table(
            "showdown_link_request",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("coach_id", sa.ForeignKey("coach.id"), nullable=False),
            sa.Column("showdown_userid", sa.String(18), nullable=False),
            sa.Column("code_hash", sa.String(64), nullable=False),
            sa.Column("created_at", WHEN, nullable=False),
            sa.Column("expires_at", WHEN, nullable=False),
        ),
        sa.Table(
            "session",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("coach_id", sa.ForeignKey("coach.id"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("created_at", WHEN, nullable=False),
            sa.Column("expires_at", WHEN, nullable=False),
        ),
        sa.Table(
            "battle_ticket",
            m,
            sa.Column("id", sa.Integer, primary_key=True),
            sa.Column("session_id", sa.ForeignKey("session.id"), nullable=False),
            sa.Column("token_hash", sa.String(64), nullable=False, unique=True),
            sa.Column("expires_at", WHEN, nullable=False),
        ),
    ]


def upgrade() -> None:
    db = op.get_bind()
    inspector = sa.inspect(db)
    existing = set(inspector.get_table_names())
    for table in tables():
        if table.name not in existing:
            table.create(db)
            continue
        found = {c["name"] for c in inspector.get_columns(table.name)}
        wanted = {c.name for c in table.columns}
        if found != wanted:
            raise RuntimeError(
                f"The {table.name!r} table has different columns than expected "
                f"({sorted(found ^ wanted)}), so this database was left alone."
            )
