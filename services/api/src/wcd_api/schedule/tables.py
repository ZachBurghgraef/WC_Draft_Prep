"""Schedule and Match tables. A change here needs a migration too (`docs/migrations.md`).

Like the Season's other tables, these point at Coach Slots (ADR 0015). Weeks, Matches and
Postponements stay when a Coach leaves. Availability, match offers, late notices,
arrivals, No-shows and Match Passes are about a person's days, so they go when the slot is opened
(`AccessStore._open_slots`).
"""

from __future__ import annotations

from sqlalchemy import JSON, Column, Date, ForeignKey, Integer, String, Table, UniqueConstraint

from wcd_api.db import UtcDateTime, metadata

weeks = Table(
    "week",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("season_id", ForeignKey("season.id"), nullable=False),
    Column("number", Integer, nullable=False),  # from 1
    Column("kind", String(16), nullable=False),  # "regular" | "rivalry" | "catch-up"
    # The Weekly Deadline isn't stored: it follows from this and the Season's settings.
    Column("starts_on", Date, nullable=False),
    UniqueConstraint("season_id", "number", name="one_week_per_number"),
)

# No status column: a Match is agreed once it has a time, and over once it has a result.
matches = Table(
    "match",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("week_id", ForeignKey("week.id"), nullable=False),  # moves with a Postponement
    Column("slot_a_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("slot_b_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("plays_at", UtcDateTime),
    Column("result", String(16)),  # "battle" | "forfeit" | "double-forfeit" | "admin"
    Column("winner_slot_id", ForeignKey("coach_slot.id")),  # none in a Double Forfeit
    Column("margin", Integer),  # the winner's Differential; the loser's is its negative
    Column("decided_at", UtcDateTime),
)

postponements = Table(
    "postponement",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("match_id", ForeignKey("match.id"), nullable=False),
    Column("from_week_id", ForeignKey("week.id"), nullable=False),
    Column(
        "reason", String(16), nullable=False
    ),  # "agreed" | "no-overlap" | "window-missed" | "admin"
    Column("at", UtcDateTime, nullable=False),
)

# What one Coach suggested and the other hasn't answered. A newer one replaces it.
match_offers = Table(
    "match_offer",
    metadata,
    Column("match_id", ForeignKey("match.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),  # whose suggestion it is
    Column("plays_at", UtcDateTime),  # none: a Postponement
    Column("at", UtcDateTime, nullable=False),
)

# For the whole week, not one Match: a Coach may not know their opponent yet (Rivalry Week).
availabilities = Table(
    "availability",
    metadata,
    Column("week_id", ForeignKey("week.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("times", JSON, nullable=False),  # [start, end] pairs, UTC
    Column("entered_at", UtcDateTime, nullable=False),
)

late_notices = Table(
    "late_notice",
    metadata,
    Column("match_id", ForeignKey("match.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("at", UtcDateTime, nullable=False),
)

# Coaches who used the Battle Server in the Match Window of the agreed time.
arrivals = Table(
    "arrival",
    metadata,
    Column("match_id", ForeignKey("match.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("at", UtcDateTime, nullable=False),
)

# Coaches who neither arrived nor gave notice by the end of a Match Window.
no_shows = Table(
    "no_show",
    metadata,
    Column("match_id", ForeignKey("match.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("plays_at", UtcDateTime, primary_key=True),  # the time they missed
)

# The Match a Coach last said they're about to play. A new one replaces it, and one for a Match
# that has a result means nothing.
match_passes = Table(
    "match_pass",
    metadata,
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("match_id", ForeignKey("match.id"), nullable=False),
    Column("at", UtcDateTime, nullable=False),
)
