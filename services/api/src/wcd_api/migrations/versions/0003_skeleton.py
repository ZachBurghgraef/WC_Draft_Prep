"""Empty tables for the planned back end: schedule, Matches, Battles, saved prep and Events."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.create_table(
        "event",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("league_id", sa.Integer(), nullable=False),
        sa.Column("title", sa.String(length=100), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["league_id"],
            ["league.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "prep_note",
        sa.Column("season_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("opponent_slot_id", sa.Integer(), nullable=False),
        sa.Column("text", sa.Text(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["opponent_slot_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["season_id"],
            ["season.id"],
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("season_id", "slot_id", "opponent_slot_id"),
    )
    op.create_table(
        "prep_set",
        sa.Column("season_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("opponent_slot_id", sa.Integer(), nullable=False),
        sa.Column("species_id", sa.String(length=64), nullable=False),
        sa.Column("set", sa.JSON(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["opponent_slot_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["season_id"],
            ["season.id"],
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("season_id", "slot_id", "opponent_slot_id", "species_id"),
    )
    op.create_table(
        "week",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("season_id", sa.Integer(), nullable=False),
        sa.Column("number", sa.Integer(), nullable=False),
        sa.Column("kind", sa.String(length=16), nullable=False),
        sa.Column("starts_on", sa.Date(), nullable=False),
        sa.ForeignKeyConstraint(
            ["season_id"],
            ["season.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("season_id", "number", name="one_week_per_number"),
    )
    op.create_table(
        "availability",
        sa.Column("week_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("times", sa.JSON(), nullable=False),
        sa.Column("entered_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["week_id"],
            ["week.id"],
        ),
        sa.PrimaryKeyConstraint("week_id", "slot_id"),
    )
    op.create_table(
        "match",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("week_id", sa.Integer(), nullable=False),
        sa.Column("slot_a_id", sa.Integer(), nullable=False),
        sa.Column("slot_b_id", sa.Integer(), nullable=False),
        sa.Column("plays_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("result", sa.String(length=16), nullable=True),
        sa.Column("winner_slot_id", sa.Integer(), nullable=True),
        sa.Column("margin", sa.Integer(), nullable=True),
        sa.Column("decided_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["slot_a_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["slot_b_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["week_id"],
            ["week.id"],
        ),
        sa.ForeignKeyConstraint(
            ["winner_slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "battle",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("league_id", sa.Integer(), nullable=False),
        sa.Column("match_id", sa.Integer(), nullable=True),
        sa.Column("source", sa.String(length=16), nullable=False),
        sa.Column("source_id", sa.String(length=100), nullable=False),
        sa.Column("format_id", sa.String(length=64), nullable=False),
        sa.Column("p1_slot_id", sa.Integer(), nullable=True),
        sa.Column("p2_slot_id", sa.Integer(), nullable=True),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(
            ["league_id"],
            ["league.id"],
        ),
        sa.ForeignKeyConstraint(
            ["match_id"],
            ["match.id"],
        ),
        sa.ForeignKeyConstraint(
            ["p1_slot_id"],
            ["coach_slot.id"],
        ),
        sa.ForeignKeyConstraint(
            ["p2_slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("league_id", "source", "source_id", name="saved_once_per_league"),
    )
    op.create_table(
        "late_notice",
        sa.Column("match_id", sa.Integer(), nullable=False),
        sa.Column("slot_id", sa.Integer(), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["match_id"],
            ["match.id"],
        ),
        sa.ForeignKeyConstraint(
            ["slot_id"],
            ["coach_slot.id"],
        ),
        sa.PrimaryKeyConstraint("match_id", "slot_id"),
    )
    op.create_table(
        "postponement",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("match_id", sa.Integer(), nullable=False),
        sa.Column("from_week_id", sa.Integer(), nullable=False),
        sa.Column("reason", sa.String(length=16), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["from_week_id"],
            ["week.id"],
        ),
        sa.ForeignKeyConstraint(
            ["match_id"],
            ["match.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_table(
        "battle_stat",
        sa.Column("battle_id", sa.Integer(), nullable=False),
        sa.Column("side", sa.String(length=2), nullable=False),
        sa.Column("species_id", sa.String(length=64), nullable=False),
        sa.Column("kos", sa.Integer(), nullable=False),
        sa.Column("indirect_kos", sa.Integer(), nullable=False),
        sa.Column("fainted", sa.Boolean(), nullable=False),
        sa.Column("damage_dealt", sa.Integer(), nullable=False),
        sa.Column("damage_taken", sa.Integer(), nullable=False),
        sa.Column("switches_in", sa.Integer(), nullable=False),
        sa.Column("revealed", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(
            ["battle_id"],
            ["battle.id"],
        ),
        sa.PrimaryKeyConstraint("battle_id", "side", "species_id"),
    )
