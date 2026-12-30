"""Changes to Tera Captains after the Draft are recorded and limited, two per Coach by default.

A trade that hasn't started yet moves its dropped captain into the new table. Changes from before
this weren't recorded, so they don't count against anyone."""

import sqlalchemy as sa
from alembic import op

revision = "0017"
down_revision = "0016"


def upgrade() -> None:
    with op.batch_alter_table("season") as table:
        table.add_column(
            sa.Column("captain_changes", sa.Integer(), nullable=False, server_default="2")
        )
        table.add_column(
            sa.Column(
                "free_captain_replacement", sa.Boolean(), nullable=False, server_default=sa.true()
            )
        )
    op.create_table(
        "captain_change",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("pool_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("dropped", sa.String(length=64), nullable=True),
        sa.Column("added", sa.String(length=64), nullable=True),
        sa.Column("by_trade", sa.Boolean(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("starts_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["pool_id"], ["pool.id"]),
        sa.ForeignKeyConstraint(["slot_id"], ["coach_slot.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.execute(
        "INSERT INTO captain_change (pool_id, slot_id, dropped, by_trade, at, starts_at)"
        " SELECT pool_id, slot_id, dropped, dropped_captain, at, starts_at FROM free_agent_trade"
        " WHERE dropped_captain AND starts_at > CURRENT_TIMESTAMP ORDER BY id"
    )
    with op.batch_alter_table("free_agent_trade") as table:
        table.drop_column("dropped_captain")
