"""Free Agent Trades, and the Season settings that limit them."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"


def upgrade() -> None:
    with op.batch_alter_table("season") as table:
        table.add_column(
            sa.Column("free_agent_trades", sa.Integer(), nullable=False, server_default="5")
        )
        table.add_column(sa.Column("last_trade_day", sa.Date(), nullable=True))
    op.create_table(
        "free_agent_trade",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("pool_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("dropped", sa.String(length=64), nullable=False),
        sa.Column("added", sa.String(length=64), nullable=False),
        sa.Column("points", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["pool_id"],
            ["pool.id"],
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
