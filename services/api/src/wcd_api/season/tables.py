"""Season and Draft tables. A change here needs a migration too (`docs/migrations.md`).

Nothing here points at a Coach, only at their Coach Slot, so a Coach who leaves takes nothing out of
the Season: the slot keeps its Roster and whoever claims it next carries on (ADR 0015). Planner
boards and Join Requests are the exception: they were the Coach's own, so they go when the slot is
opened.
"""

from __future__ import annotations

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    Date,
    ForeignKey,
    Integer,
    String,
    Table,
    UniqueConstraint,
    true,
)

from wcd_api.db import UtcDateTime, metadata

seasons = Table(
    "season",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("league_id", ForeignKey("league.id"), nullable=False),
    Column("name", String(100), nullable=False),
    Column("created_at", UtcDateTime, nullable=False),
    Column("format_id", String(64), nullable=False),
    Column("roster_size", Integer, nullable=False),
    Column("point_budget", Integer, nullable=False),
    Column("pick_timer_seconds", Integer, nullable=False),
    Column("tera_captains", Integer, nullable=False),
    Column("tera_budget", Integer, nullable=False),
    Column("battle_bans", JSON, nullable=False),  # moves, abilities and items, by name
    Column("free_agent_trades", Integer, nullable=False),  # how many each Coach may make
    # How many Tera Captains each Coach may change after the Draft (`captains.py`).
    Column("captain_changes", Integer, nullable=False, server_default="2"),
    # Whether replacing a captain dropped in a trade leaves that number alone.
    Column("free_captain_replacement", Boolean, nullable=False, server_default=true()),
    Column("last_trade_day", Date),  # in deadline_zone; none: no end set yet
    Column("deadline_day", Integer, nullable=False),  # 0 is the day the week starts
    Column("deadline_time", String(5), nullable=False),  # "23:59"
    Column("deadline_zone", String(64), nullable=False),
    Column("tier_list_source", String(200), nullable=False),
    # Every Weekly Deadline up to here was dealt with. One that an Admin moved into the past isn't
    # after this, so it forfeits nobody.
    Column("settled_until", UtcDateTime),
)

# The Tier List. A Pokémon with no row, or no points, can't be drafted. One with no `tera_points`
# can't be a Tera Captain.
tier_entries = Table(
    "tier_entry",
    metadata,
    Column("season_id", ForeignKey("season.id"), primary_key=True),
    Column("species_id", String(64), primary_key=True),
    Column("points", Integer),
    Column("tera_points", Integer),
    Column("banned", Boolean, nullable=False),
)

pools = Table(
    "pool",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("season_id", ForeignKey("season.id"), nullable=False),
    Column("name", String(64), nullable=False),
    Column("draft_at", UtcDateTime),
)

pool_slots = Table(
    "pool_slot",
    metadata,
    # One Pool per Coach Slot per Season.
    Column("season_id", ForeignKey("season.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("pool_id", ForeignKey("pool.id"), nullable=False),
    Column("position", Integer, nullable=False),  # draft order, from 0
)

# Coaches asking to play in a Season. Gone once an Admin puts them in a Pool or declines.
sign_ups = Table(
    "sign_up",
    metadata,
    Column("season_id", ForeignKey("season.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("at", UtcDateTime, nullable=False),
)

# A Pool's Draft, from the moment it starts. What happened in it is `draft_event`.
drafts = Table(
    "draft",
    metadata,
    Column("pool_id", ForeignKey("pool.id"), primary_key=True),
    Column("status", String(16), nullable=False),  # "live" | "paused" | "done"
    # What it was run with. The Season's may be corrected afterwards, and the turns depend on it.
    Column("roster_size", Integer, nullable=False),
    Column("version", Integer, nullable=False),  # goes up with every change
    Column("turn_ends_at", UtcDateTime),  # while live
    Column("seconds_left", Integer),  # while paused
    Column("pause_reason", String(32)),  # "admin" | "nobody-picking"
)

draft_events = Table(
    "draft_event",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("pool_id", ForeignKey("pool.id"), nullable=False),
    Column("seq", Integer, nullable=False),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("species_id", String(64)),  # none for a Skipped Pick
    Column("points", Integer),
    Column("at", UtcDateTime, nullable=False),
    UniqueConstraint("pool_id", "seq", name="one_event_at_a_time"),
    UniqueConstraint("pool_id", "species_id", name="drafted_once_per_pool"),
)

tera_captains = Table(
    "tera_captain",
    metadata,
    Column("pool_id", ForeignKey("pool.id"), primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), primary_key=True),
    Column("species_id", String(64), primary_key=True),
)

# In the order they were made. Rosters are worked out from the Draft and these (`trades.py`).
free_agent_trades = Table(
    "free_agent_trade",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("pool_id", ForeignKey("pool.id"), nullable=False),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("dropped", String(64), nullable=False),
    Column("added", String(64), nullable=False),
    Column("points", Integer, nullable=False),
    Column("at", UtcDateTime, nullable=False),
    # `at`, or the next week if it was made after a Weekly Deadline. Settled when it's made, so
    # changing the Schedule or the deadline never takes back a trade that already counts.
    Column("starts_at", UtcDateTime, nullable=False),
)

# What happened to `tera_captain` after the Draft, in order. A trade that drops one has a row too.
captain_changes = Table(
    "captain_change",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("pool_id", ForeignKey("pool.id"), nullable=False),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("dropped", String(64)),
    Column("added", String(64)),
    Column("by_trade", Boolean, nullable=False),
    Column("at", UtcDateTime, nullable=False),
    Column("starts_at", UtcDateTime, nullable=False),  # as for `free_agent_trade`
)

planner_boards = Table(
    "planner_board",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("season_id", ForeignKey("season.id"), nullable=False),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("name", String(64), nullable=False),
    Column("species", JSON, nullable=False),
    Column("tera_captains", JSON, nullable=False, server_default="[]"),
    Column("updated_at", UtcDateTime, nullable=False),
)
