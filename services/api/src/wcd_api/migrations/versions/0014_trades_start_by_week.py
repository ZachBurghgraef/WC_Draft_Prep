"""A trade remembers when it starts, and whether it dropped a Tera Captain, who stays one until
then. Every trade made before this counted at once."""

import sqlalchemy as sa
from alembic import op

revision = "0014"
down_revision = "0013"


def upgrade() -> None:
    with op.batch_alter_table("free_agent_trade") as table:
        table.add_column(sa.Column("starts_at", sa.DateTime(timezone=True), nullable=True))
        table.add_column(
            sa.Column("dropped_captain", sa.Boolean(), nullable=False, server_default=sa.false())
        )
    op.execute("UPDATE free_agent_trade SET starts_at = at")
    with op.batch_alter_table("free_agent_trade") as table:
        table.alter_column("starts_at", existing_type=sa.DateTime(timezone=True), nullable=False)
