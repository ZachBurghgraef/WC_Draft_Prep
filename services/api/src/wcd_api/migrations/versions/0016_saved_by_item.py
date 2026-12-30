"""Damage a Pokémon only survived because of an item, such as Focus Sash."""

import sqlalchemy as sa
from alembic import op

revision = "0016"
down_revision = "0015"


def upgrade() -> None:
    with op.batch_alter_table("battle_stat") as table:
        table.add_column(
            sa.Column("saved_by_item", sa.Integer(), nullable=False, server_default="0")
        )
