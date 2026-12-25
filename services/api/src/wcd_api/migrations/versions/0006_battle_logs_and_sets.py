"""Each Battle's logs, and the Set each Pokémon brought."""

import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade() -> None:
    op.create_table(
        "battle_log",
        sa.Column("battle_id", sa.Integer(), nullable=False),
        sa.Column("spectator_view", sa.LargeBinary(), nullable=False),
        sa.Column("full_log", sa.LargeBinary()),
        sa.Column("input_log", sa.LargeBinary()),
        sa.ForeignKeyConstraint(
            ["battle_id"],
            ["battle.id"],
        ),
        sa.PrimaryKeyConstraint("battle_id"),
    )
    with op.batch_alter_table("battle_stat") as table:
        table.add_column(sa.Column("set", sa.JSON()))
