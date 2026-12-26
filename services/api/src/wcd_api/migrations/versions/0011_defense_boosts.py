"""Each time a Pokémon raised its defenses, and how both sides stood."""

import sqlalchemy as sa
from alembic import op

revision = "0011"
down_revision = "0009"


def upgrade() -> None:
    with op.batch_alter_table("battle_stat") as table:
        table.add_column(sa.Column("defense_boosts", sa.JSON()))
