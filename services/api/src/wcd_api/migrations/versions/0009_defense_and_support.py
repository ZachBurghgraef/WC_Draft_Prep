"""What best defense and best support are ranked by."""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade() -> None:
    with op.batch_alter_table("battle_stat") as table:
        for name in (
            "absorbed",
            "healed",
            "statuses",
            "status_damage",
            "hazard_damage",
            "turns_lost",
        ):
            table.add_column(sa.Column(name, sa.Integer(), nullable=False, server_default="0"))
