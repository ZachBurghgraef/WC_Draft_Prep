"""Each Draft keeps the Roster size it was run with, so a Season's can be corrected afterwards.

Until now the size was fixed once a Draft started, so every Draft so far used its Season's.
"""

import sqlalchemy as sa
from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    with op.batch_alter_table("draft") as table:
        table.add_column(sa.Column("roster_size", sa.Integer()))
    op.execute(
        "UPDATE draft SET roster_size = (SELECT season.roster_size FROM season"
        " JOIN pool ON pool.season_id = season.id WHERE pool.id = draft.pool_id)"
    )
    with op.batch_alter_table("draft") as table:
        table.alter_column("roster_size", existing_type=sa.Integer(), nullable=False)
