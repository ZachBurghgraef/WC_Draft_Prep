"""Who turned up for a Match, and who didn't."""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    op.create_table(
        "arrival",
        sa.Column("match_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["match.id"]),
        sa.ForeignKeyConstraint(["slot_id"], ["coach_slot.id"]),
        sa.PrimaryKeyConstraint("match_id", "slot_id"),
    )
    op.create_table(
        "no_show",
        sa.Column("match_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("plays_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["match_id"], ["match.id"]),
        sa.ForeignKeyConstraint(["slot_id"], ["coach_slot.id"]),
        sa.PrimaryKeyConstraint("match_id", "slot_id", "plays_at"),
    )
