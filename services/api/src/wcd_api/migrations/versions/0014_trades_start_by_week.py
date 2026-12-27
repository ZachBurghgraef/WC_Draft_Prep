"""A trade remembers whether it dropped a Tera Captain, who stays one until the trade starts."""

import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"


def upgrade() -> None:
    with op.batch_alter_table("free_agent_trade") as table:
        table.add_column(
            sa.Column("dropped_captain", sa.Boolean(), nullable=False, server_default=sa.false())
        )
