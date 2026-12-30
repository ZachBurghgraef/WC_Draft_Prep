"""Battle tables. A change here needs a migration too (`docs/migrations.md`).

Rows point at Coach Slots, never at a Showdown username (ADR 0013, ADR 0015). The logs are here too,
compressed, so the database's backups cover them (ADR 0014): a Season of them is a few megabytes.
"""

from __future__ import annotations

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    ForeignKey,
    Integer,
    LargeBinary,
    String,
    Table,
    UniqueConstraint,
)

from wcd_api.db import UtcDateTime, metadata

battles = Table(
    "battle",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("league_id", ForeignKey("league.id"), nullable=False),
    Column("match_id", ForeignKey("match.id")),  # none once an Admin undid its result
    Column("source", String(16), nullable=False),  # "battle-server" | "showdown-replay"
    Column("source_id", String(100), nullable=False),  # the room and when it began, or the replay
    Column("format_id", String(64), nullable=False),
    Column("p1_slot_id", ForeignKey("coach_slot.id")),
    Column("p2_slot_id", ForeignKey("coach_slot.id")),
    Column("started_at", UtcDateTime, nullable=False),
    Column("ended_at", UtcDateTime),  # none while it's live
    UniqueConstraint("league_id", "source", "source_id", name="saved_once_per_league"),
)

# What one Pokémon did in one Battle. Facts only: the site ranks them.
battle_stats = Table(
    "battle_stat",
    metadata,
    Column("battle_id", ForeignKey("battle.id"), primary_key=True),
    Column("side", String(2), primary_key=True),  # "p1" | "p2"
    Column("species_id", String(64), primary_key=True),
    Column("kos", Integer, nullable=False),
    Column("indirect_kos", Integer, nullable=False),  # poison, hazards and so on; not in `kos`
    Column("fainted", Boolean, nullable=False),
    Column("damage_dealt", Integer, nullable=False),  # % of max HP
    Column("damage_taken", Integer, nullable=False),
    Column("switches_in", Integer, nullable=False),
    # Zero for Battles saved before migration 0009.
    Column(
        "absorbed", Integer, nullable=False, server_default="0"
    ),  # from the opponent's move as it switched in
    # The part of `absorbed` it only survived because of an item. Zero before migration 0015.
    Column("saved_by_item", Integer, nullable=False, server_default="0"),
    Column("healed", Integer, nullable=False, server_default="0"),  # teammates it healed too
    Column("statuses", Integer, nullable=False, server_default="0"),  # given to opponents
    Column("status_damage", Integer, nullable=False, server_default="0"),
    Column("hazard_damage", Integer, nullable=False, server_default="0"),
    Column(
        "turns_lost", Integer, nullable=False, server_default="0"
    ),  # by opponents, to its paralysis, sleep or freeze
    # Each time a move raised its defenses, with both sides' condition. The site works out from both
    # Sets whether that changed the 1v1 (ADR 0002), so nothing here says.
    Column("defense_boosts", JSON(none_as_null=True)),
    Column("revealed", JSON, nullable=False),  # move, item, ability or Tera type -> turn
    # The exact Set it brought. None for a replay, which only shows what was revealed.
    Column("set", JSON(none_as_null=True)),
)

# What the Battle said, line by line, packed by `logs.pack`. No Showdown names or chat.
battle_logs = Table(
    "battle_log",
    metadata,
    Column("battle_id", ForeignKey("battle.id"), primary_key=True),
    Column("spectator_view", LargeBinary, nullable=False),
    Column("full_log", LargeBinary),  # none for a replay, like the input log
    Column("input_log", LargeBinary),  # the seed, the Teams and every choice: enough to replay it
)
