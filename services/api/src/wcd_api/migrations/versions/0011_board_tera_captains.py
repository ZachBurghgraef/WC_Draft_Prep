"""A planner board remembers its Tera Captains."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0010"


def upgrade() -> None:
    with op.batch_alter_table("planner_board") as table:
        table.add_column(sa.Column("tera_captains", sa.JSON(), nullable=False, server_default="[]"))
