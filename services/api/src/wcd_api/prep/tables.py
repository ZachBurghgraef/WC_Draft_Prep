"""Saved prep, private to the Coach who wrote it. A change here needs a migration too
(`docs/migrations.md`).

Like planner boards, these go when the Coach Slot is opened (`AccessStore._open_slots`).
"""

from __future__ import annotations

from sqlalchemy import JSON, Column, ForeignKey, String, Table, Text

from wcd_api.db import UtcDateTime, metadata

prep_sets = Table(
    "prep_set",
    metadata,
    Column("season_id", ForeignKey("season.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("opponent_slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("species_id", String(64), primary_key=True),
    Column("set", JSON, nullable=False),
    Column("updated_at", UtcDateTime, nullable=False),
)

prep_notes = Table(
    "prep_note",
    metadata,
    Column("season_id", ForeignKey("season.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("opponent_slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("text", Text, nullable=False),
    Column("updated_at", UtcDateTime, nullable=False),
)
