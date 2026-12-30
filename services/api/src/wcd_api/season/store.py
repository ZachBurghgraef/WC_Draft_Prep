"""Seasons: an Admin's setup, and each Pool's live Draft.

`draft.py` holds the rules of a Draft; this module gives them a clock and a memory. Every change to
a Draft takes that Draft's row first, so two people clicking at once are handled in turn.

The clock runs on the server. `expire_turns` is called every second by the API, and before every
read or change, so nobody can pick after their Pick Timer ran out. If the API itself was down when
a turn ran out, the Coach gets a fresh timer instead of a Skipped Pick.
"""

from __future__ import annotations

import random
from collections.abc import Sequence
from dataclasses import dataclass, field, fields, replace
from datetime import date, datetime, timedelta
from typing import Any, NamedTuple
from zoneinfo import ZoneInfo

from sqlalchemy import Connection, Engine, Row, func, insert, select, update

from wcd_api.access.store import Clock, coaches, slots, utc_now
from wcd_api.refusals import Refused
from wcd_api.schedule.rules import trade_starts
from wcd_api.schedule.tables import weeks
from wcd_api.season.captains import CaptainChange, check_changes
from wcd_api.season.draft import (
    Draft,
    Draftable,
    DraftError,
    DraftRules,
    Event,
    Pick,
    Skip,
    check_tera_captains,
)
from wcd_api.season.format import FormatData, species_key
from wcd_api.season.rosters import CoachRoster, coach_rosters
from wcd_api.season.tables import (
    captain_changes,
    draft_events,
    drafts,
    free_agent_trades,
    planner_boards,
    pool_slots,
    pools,
    seasons,
    sign_ups,
    tera_captains,
    tier_entries,
)
from wcd_api.season.trades import Trade, check_trade

SERVER_WAS_AWAY = timedelta(minutes=1)
MOST_BOARDS = 20


class SeasonError(Refused):
    """A refused setup step."""


@dataclass(frozen=True)
class SeasonSettings:
    """What an Admin may change. The defaults are the League's rules in ADR 0008."""

    roster_size: int = 8
    point_budget: int = 90
    pick_timer_seconds: int = 300
    tera_captains: int = 2
    tera_budget: int = 28
    battle_bans: list[str] = field(default_factory=lambda: ["Last Respects", "Shed Tail", "Moody"])
    free_agent_trades: int = 5
    captain_changes: int = 2
    free_captain_replacement: bool = True
    # "The first half of the Season" as a day, set by hand until there is a Schedule.
    last_trade_day: date | None = None
    deadline_day: int = 3  # the week's fourth day: Thursday if it starts on a Monday
    deadline_time: str = "23:59"
    deadline_zone: str = "America/New_York"


# Changing these during a Draft would make finished Picks illegal. See `Season.rules_fixed`.
FIXED_BY_THE_DRAFT = ("roster_size", "point_budget", "tera_captains", "tera_budget")


@dataclass(frozen=True)
class PoolSlot:
    slot_id: int
    label: str
    coach_name: str | None


@dataclass(frozen=True)
class Pool:
    id: int
    season_id: int
    name: str
    draft_at: datetime | None
    draft_status: str  # "waiting" | "live" | "paused" | "done"
    order: tuple[PoolSlot, ...]


@dataclass(frozen=True)
class Season:
    id: int
    league_id: int
    name: str
    format_id: str
    format_name: str
    settings: SeasonSettings
    tier_list_source: str
    pools: tuple[Pool, ...]
    sign_ups: tuple[PoolSlot, ...]  # oldest first; only Admins may see other Coaches'

    @property
    def drafting_started(self) -> bool:
        return any(p.draft_status != "waiting" for p in self.pools)

    @property
    def rules_fixed(self) -> bool:
        """From the first Draft's start until every Pool's is finished. After that an Admin may
        correct the rules, and `roster_problems` says which Rosters they no longer fit."""
        return self.drafting_started and any(p.draft_status != "done" for p in self.pools)


@dataclass(frozen=True)
class TierEntry:
    species_id: str
    name: str
    points: int | None
    tera_points: int | None  # what it costs as a Tera Captain; None: it can't be one
    banned: bool


class Price(NamedTuple):
    """A Pokémon's line in the Tier List."""

    points: int | None
    tera_points: int | None
    banned: bool = False


@dataclass(frozen=True)
class DraftRoom:
    """Everything the draft room shows, at one version."""

    season: Season
    pool: Pool
    status: str
    version: int
    seconds_left: int | None
    pause_reason: str | None
    draft: Draft | None  # None until it starts
    rosters: dict[int, CoachRoster]  # by Coach Slot; empty until it starts


@dataclass(frozen=True)
class LoggedTrade:
    """A Free Agent Trade as the League sees it."""

    trade: Trade
    coach_name: str
    at: datetime
    starts_at: datetime  # `at`, or the next week if it was made late in one


@dataclass(frozen=True)
class LoggedCaptainChange:
    """A change of Tera Captain as the League sees it."""

    change: CaptainChange
    coach_name: str
    at: datetime
    starts_at: datetime


@dataclass(frozen=True)
class Board:
    id: int
    name: str
    species: list[str]
    tera_captains: list[str]  # some of `species`


class SeasonStore:
    def __init__(self, engine: Engine, format_: FormatData, *, clock: Clock = utc_now) -> None:
        self._engine = engine
        self._format = format_
        self._now = clock

    # --- Seasons -------------------------------------------------------------------------------

    def create_season(self, league_id: int, name: str) -> Season:
        """Start a Season with one empty Pool: Coaches sign up and an Admin puts them in. It
        copies the settings and Tier List of the League's last Season, or starts from the
        defaults."""
        with self._engine.begin() as db:
            last = db.execute(
                select(seasons)
                .where(seasons.c.league_id == league_id)
                .order_by(seasons.c.id.desc())
                .limit(1)
            ).first()
            settings = replace(_settings(last), last_trade_day=None) if last else SeasonSettings()
            season_id = _inserted(
                db,
                insert(seasons).values(
                    league_id=league_id,
                    name=name,
                    created_at=self._now(),
                    format_id=self._format.id,
                    tier_list_source=last.tier_list_source if last else "",
                    **_columns(settings),
                ),
            )
            if last:
                copied = select(
                    tier_entries.c.species_id,
                    tier_entries.c.points,
                    tier_entries.c.tera_points,
                    tier_entries.c.banned,
                ).where(tier_entries.c.season_id == last.id)
                rows = [{"season_id": season_id, **r._mapping} for r in db.execute(copied)]
                if rows:
                    db.execute(insert(tier_entries), rows)
            else:
                self._load_default_tier_list(db, season_id)
            db.execute(insert(pools).values(season_id=season_id, name="Pool A"))
        return self.season(season_id)

    def current_season(self, league_id: int) -> Season | None:
        """The League's newest Season."""
        with self._engine.connect() as db:
            season_id = db.execute(
                select(func.max(seasons.c.id)).where(seasons.c.league_id == league_id)
            ).scalar_one()
            return self._season(db, season_id) if season_id is not None else None

    def season_names(self, league_id: int) -> list[tuple[int, str]]:
        """Every Season of a League, as (id, name), newest first."""
        with self._engine.connect() as db:
            rows = db.execute(
                select(seasons.c.id, seasons.c.name)
                .where(seasons.c.league_id == league_id)
                .order_by(seasons.c.id.desc())
            )
            return [(r.id, r.name) for r in rows]

    def season(self, season_id: int) -> Season:
        with self._engine.connect() as db:
            return self._season(db, season_id)

    def update_settings(self, season_id: int, name: str, settings: SeasonSettings) -> Season:
        try:
            ZoneInfo(settings.deadline_zone)
        except (KeyError, ValueError, OSError):
            raise SeasonError("bad-time-zone", "That isn't a time zone we know.") from None
        with self._engine.begin() as db:
            self._lock_season(db, season_id)
            season = self._season(db, season_id)
            if season.rules_fixed and any(
                getattr(season.settings, f) != getattr(settings, f) for f in FIXED_BY_THE_DRAFT
            ):
                raise _fixed("The roster size, point budget and Tera Captain limits are")
            db.execute(
                update(seasons)
                .where(seasons.c.id == season_id)
                .values(name=name, **_columns(settings))
            )
        return self.season(season_id)

    # --- Tier List -----------------------------------------------------------------------------

    def tier_list(self, season_id: int) -> list[TierEntry]:
        """Every Pokémon in the Season's format, by name, with its Point Value if it has one."""
        with self._engine.connect() as db:
            self._season_row(db, season_id)
            rows = db.execute(
                select(tier_entries).where(tier_entries.c.season_id == season_id)
            ).all()
        known = {r.species_id: r for r in rows}
        return [
            TierEntry(
                species_id=key,
                name=name,
                points=known[key].points if key in known else None,
                tera_points=known[key].tera_points if key in known else None,
                banned=known[key].banned if key in known else False,
            )
            for key, name in sorted(self._format.species.items(), key=lambda kv: kv[1])
        ]

    def set_tier_entry(self, season_id: int, species_id: str, price: Price) -> None:
        if species_id not in self._format.species:
            raise SeasonError("unknown-pokemon", "There's no such Pokémon in this format.")
        with self._engine.begin() as db:
            self._lock_season(db, season_id)
            self._keep_tier_list_fixed(db, season_id)
            db.execute(
                tier_entries.delete()
                .where(tier_entries.c.season_id == season_id)
                .where(tier_entries.c.species_id == species_id)
            )
            db.execute(
                insert(tier_entries).values(
                    season_id=season_id, species_id=species_id, **price._asdict()
                )
            )

    def import_tier_list(self, season_id: int, text: str, source: str) -> list[str]:
        """Replace the Tier List with pasted lines of "Pokémon, points" or "Pokémon, points,
        points as a Tera Captain" (see `_read_price`). Returns the lines it couldn't read; if there
        are any, nothing changes."""
        entries: dict[str, Price] = {}
        problems = []
        for line in filter(str.strip, text.splitlines()):
            name, *values = line.replace("\t", ",").split(",")
            key, price = species_key(name), _read_price(values)
            if key not in self._format.species or key in entries or price is None:
                problems.append(line.strip())
            else:
                entries[key] = price
        if not entries and not problems:
            raise SeasonError("empty-tier-list", "There's nothing in that list.")
        if problems:
            return problems
        with self._engine.begin() as db:
            self._lock_season(db, season_id)
            self._keep_tier_list_fixed(db, season_id)
            self._replace_tier_list(db, season_id, entries, source)
        return []

    def reset_tier_list(self, season_id: int) -> None:
        """Go back to the point values that ship with the site."""
        with self._engine.begin() as db:
            self._lock_season(db, season_id)
            self._keep_tier_list_fixed(db, season_id)
            self._load_default_tier_list(db, season_id)

    def _load_default_tier_list(self, db: Connection, season_id: int) -> None:
        default = self._format.default_tier_list
        entries = {
            key: Price(default.points.get(key), default.tera_points.get(key), key in default.banned)
            for key in (*default.points, *default.banned)
            if key in self._format.species
        }
        self._replace_tier_list(db, season_id, entries, default.source)

    @staticmethod
    def _replace_tier_list(
        db: Connection, season_id: int, entries: dict[str, Price], source: str
    ) -> None:
        db.execute(tier_entries.delete().where(tier_entries.c.season_id == season_id))
        if entries:
            db.execute(
                insert(tier_entries),
                [
                    {"season_id": season_id, "species_id": key, **price._asdict()}
                    for key, price in entries.items()
                ],
            )
        db.execute(update(seasons).where(seasons.c.id == season_id).values(tier_list_source=source))

    def _keep_tier_list_fixed(self, db: Connection, season_id: int) -> None:
        if self._season(db, season_id).rules_fixed:
            raise _fixed("Point values are")

    # --- Pools ---------------------------------------------------------------------------------

    def pool(self, pool_id: int) -> Pool:
        with self._engine.connect() as db:
            return self._pool(db, pool_id)

    def add_pool(self, season_id: int, name: str) -> Pool:
        with self._engine.begin() as db:
            self._season_row(db, season_id)
            pool_id = _inserted(db, insert(pools).values(season_id=season_id, name=name))
        return self.pool(pool_id)

    def update_pool(self, pool_id: int, name: str, draft_at: datetime | None) -> Pool:
        with self._engine.begin() as db:
            self._pool(db, pool_id)
            db.execute(
                update(pools).where(pools.c.id == pool_id).values(name=name, draft_at=draft_at)
            )
        return self.pool(pool_id)

    def remove_pool(self, pool_id: int) -> None:
        with self._engine.begin() as db:
            self._lock_waiting_pool(db, pool_id)
            db.execute(pool_slots.delete().where(pool_slots.c.pool_id == pool_id))
            db.execute(pools.delete().where(pools.c.id == pool_id))

    def set_order(self, pool_id: int, slot_ids: Sequence[int]) -> Pool:
        """Put exactly these Coach Slots in a Pool, in this draft order. A slot in another Pool
        moves here; one left out is in no Pool."""
        with self._engine.begin() as db:
            pool = self._lock_waiting_pool(db, pool_id)
            season = self._season(db, pool.season_id)
            in_league = set(
                db.execute(select(slots.c.id).where(slots.c.league_id == season.league_id))
                .scalars()
                .all()
            )
            if len(set(slot_ids)) != len(slot_ids) or not set(slot_ids) <= in_league:
                raise SeasonError("unknown-slot", "Those aren't all coach slots in this league.")
            for other in season.pools:
                if other.draft_status != "waiting" and {s.slot_id for s in other.order} & set(
                    slot_ids
                ):
                    raise SeasonError(
                        "already-drafting", f"A coach there is already drafting in {other.name}."
                    )
            self._set_order(db, pool.season_id, pool_id, slot_ids)
        return self.pool(pool_id)

    def shuffle_order(self, pool_id: int) -> Pool:
        order = [s.slot_id for s in self.pool(pool_id).order]
        random.SystemRandom().shuffle(order)
        return self.set_order(pool_id, order)

    @staticmethod
    def _set_order(db: Connection, season_id: int, pool_id: int, slot_ids: Sequence[int]) -> None:
        db.execute(pool_slots.delete().where(pool_slots.c.pool_id == pool_id))
        db.execute(
            pool_slots.delete()
            .where(pool_slots.c.season_id == season_id)
            .where(pool_slots.c.slot_id.in_(slot_ids))
        )
        # Whoever has a Pool isn't waiting for one any more.
        db.execute(
            sign_ups.delete()
            .where(sign_ups.c.season_id == season_id)
            .where(sign_ups.c.slot_id.in_(slot_ids))
        )
        if slot_ids:
            db.execute(
                insert(pool_slots),
                [
                    {"season_id": season_id, "pool_id": pool_id, "slot_id": s, "position": i}
                    for i, s in enumerate(slot_ids)
                ],
            )

    # --- Sign-ups --------------------------------------------------------------------------------

    def sign_up(self, season_id: int, slot_id: int) -> None:
        """Ask to play in this Season. An Admin chooses the Pool."""
        with self._engine.begin() as db:
            self._lock_season(db, season_id)
            season = self._season(db, season_id)
            for pool in season.pools:
                if slot_id in {s.slot_id for s in pool.order}:
                    raise SeasonError("already-in-a-pool", f"You're already in {pool.name}.")
            if slot_id in {s.slot_id for s in season.sign_ups}:
                return  # keep their place in the queue
            db.execute(
                insert(sign_ups).values(season_id=season_id, slot_id=slot_id, at=self._now())
            )

    def drop_sign_up(self, season_id: int, slot_id: int) -> None:
        """The Coach takes it back, or an Admin declines it. They may sign up again."""
        with self._engine.begin() as db:
            db.execute(
                sign_ups.delete()
                .where(sign_ups.c.season_id == season_id)
                .where(sign_ups.c.slot_id == slot_id)
            )

    # --- The Draft: what an Admin does ------------------------------------------------------------

    def start_draft(self, pool_id: int) -> None:
        with self._engine.begin() as db:
            pool = self._lock_waiting_pool(db, pool_id)
            if not pool.order:
                raise DraftError("empty-pool", "Put some coaches in this pool first.")
            empty = [s.label for s in pool.order if s.coach_name is None]
            if empty:
                raise DraftError("open-slots", f"Nobody has claimed {', '.join(empty)} yet.")
            season = self._season(db, pool.season_id)
            size = season.settings.roster_size
            prices = sorted(d.points for d in self._draftable(db, season.id).values())
            needed = len(pool.order) * size
            if len(prices) < needed:
                raise DraftError(
                    "short-tier-list",
                    f"This pool needs {needed} Pokémon with point values and there are "
                    f"{len(prices)}. Fill in the point list first.",
                )
            if sum(prices[:size]) > season.settings.point_budget:
                raise DraftError(
                    "budget-too-small", "Nobody could fill a roster with that point budget."
                )
            db.execute(
                insert(drafts).values(
                    pool_id=pool_id,
                    status="live",
                    roster_size=size,
                    version=1,
                    turn_ends_at=self._now() + _timer(season),
                )
            )

    def pause_draft(self, pool_id: int) -> None:
        with self._engine.begin() as db:
            row, _, _ = self._open_draft(db, pool_id)
            if row.status != "live":
                raise DraftError("not-live", "This draft isn't running.")
            left = max(1, round((row.turn_ends_at - self._now()).total_seconds()))
            self._save(db, pool_id, status="paused", seconds_left=left, pause_reason="admin")

    def resume_draft(self, pool_id: int) -> None:
        with self._engine.begin() as db:
            row, _, _ = self._open_draft(db, pool_id)
            if row.status != "paused":
                raise DraftError("not-paused", "This draft isn't paused.")
            ends = self._now() + timedelta(seconds=row.seconds_left)
            self._save(db, pool_id, status="live", turn_ends_at=ends)

    def undo(self, pool_id: int) -> None:
        """Take back the last Pick or Skipped Pick, with a full timer. A paused or finished Draft
        stays paused until the Admin resumes it."""
        with self._engine.begin() as db:
            row, season, draft = self._open_draft(db, pool_id)
            if self._trades(db, pool_id):
                raise DraftError(
                    "trades-made", "Coaches have made free agent trades, so the draft stands."
                )
            undone, draft = draft.events[-1:], draft.undo()
            # The Draft isn't over after all, so counting captain changes starts again.
            db.execute(captain_changes.delete().where(captain_changes.c.pool_id == pool_id))
            db.execute(
                draft_events.delete()
                .where(draft_events.c.pool_id == pool_id)
                .where(draft_events.c.seq == len(draft.events))
            )
            if undone and isinstance(undone[0], Pick):
                self._drop_captain(db, pool_id, undone[0].slot_id, undone[0].species_id)
            if row.status == "live":
                self._save(db, pool_id, status="live", turn_ends_at=self._now() + _timer(season))
            else:
                self._pause(db, pool_id, season, "admin")

    def finish_draft(self, pool_id: int) -> None:
        """End a Draft whose regular rounds are over while some Coaches still owe Picks."""
        with self._engine.begin() as db:
            row, _, draft = self._open_draft(db, pool_id)
            if row.status == "done" or not draft.in_catch_up_rounds:
                raise DraftError(
                    "rounds-left", "A draft can be ended early only after its last round."
                )
            self._save(db, pool_id, status="done")

    # --- The Draft: what a Coach does -------------------------------------------------------------

    def pick(self, pool_id: int, slot_id: int, species_id: str, *, captain: bool = False) -> None:
        self.expire_turns(pool_id)  # on its own, so a Skipped Pick is kept if the pick is refused
        with self._engine.begin() as db:
            row, season, draft = self._open_draft(db, pool_id)
            if row.status == "paused":
                raise DraftError("paused", "The draft is paused.")
            if row.status == "done":
                raise DraftError("draft-over", "This draft is finished.")
            if row.turn_ends_at <= self._now():
                raise DraftError("too-late", "Your time ran out.")
            before, draft = draft.turn, draft.pick(slot_id, species_id, captain=captain)
            self._append(db, pool_id, draft)
            after = draft.turn
            if after is None:
                self._save(db, pool_id, status="done")
                return
            # A Catch-up Pick and the current Pick share one timer.
            same_turn = before is not None and (before.slot_id, before.round) == (
                after.slot_id,
                after.round,
            )
            ends = row.turn_ends_at if same_turn else self._now() + _timer(season)
            self._save(db, pool_id, status="live", turn_ends_at=ends)

    def name_tera_captains(self, pool_id: int, slot_id: int, species: Sequence[str]) -> None:
        """Change who they are after the Draft, where Coaches first choose them. Made after the
        Weekly Deadline, it counts from the next week."""
        with self._engine.begin() as db:
            row, season, draft = self._open_draft(db, pool_id)
            if row.status != "done":
                raise DraftError("draft-running", "Tera Captains can be changed after the draft.")
            if slot_id not in draft.rosters:
                raise DraftError("other-pool", "You aren't in this pool.")
            mine = self._rosters(db, pool_id, season, draft, final=True)[slot_id]
            check_tera_captains(
                mine.upcoming.pokemon,
                species,
                draft.rules.captain_prices,
                most=season.settings.tera_captains,
                tera_budget=season.settings.tera_budget,
                point_budget=season.settings.point_budget,
            )
            changes = check_changes(
                slot_id,
                mine.upcoming.tera_captains,
                species,
                mine.captain_count,
                limit=season.settings.captain_changes,
                trading_open=self.trading_open(season),
            )
            self._log_captains(db, pool_id, season, changes)
            db.execute(
                tera_captains.delete()
                .where(tera_captains.c.pool_id == pool_id)
                .where(tera_captains.c.slot_id == slot_id)
            )
            if species:
                db.execute(
                    insert(tera_captains),
                    [{"pool_id": pool_id, "slot_id": slot_id, "species_id": s} for s in species],
                )
            self._save(db, pool_id, status="done")

    # --- Free Agent Trades ------------------------------------------------------------------------

    def trade(self, pool_id: int, slot_id: int, drop: str, add: str) -> None:
        """Swap a Pokémon on this Coach's Roster for a Free Agent. Dropping a Tera Captain leaves
        that place open. Made after the Weekly Deadline, it counts from the next week."""
        with self._engine.begin() as db:
            row, season, draft = self._open_draft(db, pool_id)
            if row.status != "done":
                raise DraftError("draft-running", "Free agent trades start after the draft.")
            if not self.trading_open(season):
                raise DraftError("trades-closed", "Free agent trades are over for this season.")
            rosters = self._rosters(db, pool_id, season, draft, final=True)
            mine = rosters.get(slot_id)
            now = self._now()
            trade = check_trade(
                {slot: r.upcoming.pokemon for slot, r in rosters.items()},
                slot_id,
                drop,
                add,
                pool=draft.rules.pool,
                captains=mine.upcoming.tera_captains if mine else (),
                captain_prices=draft.rules.captain_prices,
                budget=season.settings.point_budget,
                used=mine.trades_made if mine else 0,
                limit=season.settings.free_agent_trades,
            )
            db.execute(
                insert(free_agent_trades).values(
                    pool_id=pool_id,
                    slot_id=slot_id,
                    dropped=trade.dropped,
                    added=trade.added,
                    points=trade.points,
                    at=now,
                    starts_at=self._trade_starts(db, season, now),
                )
            )
            if mine and drop in mine.upcoming.tera_captains:
                self._drop_captain(db, pool_id, slot_id, drop)
                change = CaptainChange(slot_id, drop, None, by_trade=True)
                self._log_captains(db, pool_id, season, [change])
            self._save(db, pool_id, status="done")

    def _log_captains(
        self, db: Connection, pool_id: int, season: Season, changes: Sequence[CaptainChange]
    ) -> None:
        now = self._now()
        starts_at = self._trade_starts(db, season, now)
        for c in changes:
            db.execute(
                insert(captain_changes).values(
                    pool_id=pool_id,
                    slot_id=c.slot_id,
                    dropped=c.dropped,
                    added=c.added,
                    by_trade=c.by_trade,
                    at=now,
                    starts_at=starts_at,
                )
            )

    @staticmethod
    def _drop_captain(db: Connection, pool_id: int, slot_id: int, species_id: str) -> None:
        db.execute(
            tera_captains.delete()
            .where(tera_captains.c.pool_id == pool_id)
            .where(tera_captains.c.slot_id == slot_id)
            .where(tera_captains.c.species_id == species_id)
        )

    def trading_open(self, season: Season) -> bool:
        last = season.settings.last_trade_day
        zone = ZoneInfo(season.settings.deadline_zone)
        return last is None or self._now().astimezone(zone).date() <= last

    def trades(self, season: Season) -> list[LoggedTrade]:
        """Every Free Agent Trade of the Season, newest first."""
        names = {s.slot_id: s.coach_name or s.label for p in season.pools for s in p.order}
        with self._engine.connect() as db:
            rows = db.execute(
                select(free_agent_trades)
                .where(free_agent_trades.c.pool_id.in_([p.id for p in season.pools]))
                .order_by(free_agent_trades.c.id.desc())
            ).all()
        return [LoggedTrade(_trade(r), names[r.slot_id], r.at, r.starts_at) for r in rows]

    def captain_changes(self, season: Season) -> list[LoggedCaptainChange]:
        """Every change Coaches made to their Tera Captains after the Draft, newest first. One that
        a trade dropped is in `trades`."""
        names = {s.slot_id: s.coach_name or s.label for p in season.pools for s in p.order}
        with self._engine.connect() as db:
            rows = db.execute(
                select(captain_changes)
                .where(captain_changes.c.pool_id.in_([p.id for p in season.pools]))
                .where(captain_changes.c.by_trade.is_(False))
                .order_by(captain_changes.c.id.desc())
            ).all()
        return [
            LoggedCaptainChange(_captain_change(r), names[r.slot_id], r.at, r.starts_at)
            for r in rows
        ]

    @staticmethod
    def _trade_starts(db: Connection, season: Season, made_at: datetime) -> datetime:
        s = season.settings
        its_weeks = db.scalars(
            select(weeks.c.starts_on)
            .where(weeks.c.season_id == season.id)
            .order_by(weeks.c.starts_on)
        ).all()
        return trade_starts(made_at, its_weeks, s.deadline_day, s.deadline_time, s.deadline_zone)

    @staticmethod
    def _trades(db: Connection, pool_id: int) -> Sequence[Row[Any]]:
        return db.execute(
            select(free_agent_trades)
            .where(free_agent_trades.c.pool_id == pool_id)
            .order_by(free_agent_trades.c.id)
        ).all()

    # --- Rosters ----------------------------------------------------------------------------------

    def roster(self, season_id: int, slot_id: int) -> CoachRoster | None:
        """Who this Coach has in this Season. None if they aren't in a Pool there, or its Draft
        hasn't started. Only reads: a Pick Timer that ran out changes nobody's Roster."""
        with self._engine.connect() as db:
            season = self._season(db, season_id)
            pool = next((p for p in season.pools if slot_id in {s.slot_id for s in p.order}), None)
            if pool is None or pool.draft_status == "waiting":
                return None
            draft = self._draft(db, season, pool)
            final = pool.draft_status == "done"
            return self._rosters(db, pool.id, season, draft, final=final)[slot_id]

    def _rosters(
        self, db: Connection, pool_id: int, season: Season, draft: Draft, *, final: bool
    ) -> dict[int, CoachRoster]:
        captains: dict[int, list[str]] = {}
        for c in db.execute(select(tera_captains).where(tera_captains.c.pool_id == pool_id)):
            captains.setdefault(c.slot_id, []).append(c.species_id)
        rows = self._trades(db, pool_id)
        changes = db.execute(
            select(captain_changes)
            .where(captain_changes.c.pool_id == pool_id)
            .order_by(captain_changes.c.id)
        ).all()
        return coach_rosters(
            draft,
            [_trade(r) for r in rows],
            {i for i, r in enumerate(rows) if r.starts_at <= self._now()},
            captains,
            [_captain_change(r) for r in changes],
            {i for i, r in enumerate(changes) if r.starts_at <= self._now()},
            rules=replace(draft.rules, roster_size=season.settings.roster_size),
            names=self._format.species,
            final=final,
            free_replacement=season.settings.free_captain_replacement,
        )

    # --- The Draft: the room and its clock --------------------------------------------------------

    def room(self, pool_id: int) -> DraftRoom:
        self.expire_turns(pool_id)
        with self._engine.begin() as db:
            pool = self._pool(db, pool_id)
            season = self._season(db, pool.season_id)
            row = db.execute(select(drafts).where(drafts.c.pool_id == pool_id)).first()
            if row is None:
                return DraftRoom(season, pool, "waiting", 0, None, None, None, {})
            left = row.seconds_left
            if row.status == "live":
                left = max(0, round((row.turn_ends_at - self._now()).total_seconds()))
            draft = self._draft(db, season, pool)
            return DraftRoom(
                season=season,
                pool=pool,
                status=row.status,
                version=row.version,
                seconds_left=left,
                pause_reason=row.pause_reason,
                draft=draft,
                rosters=self._rosters(db, pool_id, season, draft, final=row.status == "done"),
            )

    def version(self, pool_id: int) -> int:
        """Goes up whenever the room changes; 0 until the Draft starts."""
        with self._engine.connect() as db:
            found = db.execute(
                select(drafts.c.version).where(drafts.c.pool_id == pool_id)
            ).scalar_one_or_none()
        return found or 0

    def expire_turns(self, pool_id: int | None = None) -> None:
        """Skip every Coach whose Pick Timer has run out, in one Pool or all of them."""
        due = (
            select(drafts.c.pool_id)
            .where(drafts.c.status == "live")
            .where(drafts.c.turn_ends_at <= self._now())
        )
        if pool_id is not None:
            due = due.where(drafts.c.pool_id == pool_id)
        with self._engine.connect() as db:
            overdue = db.execute(due).scalars().all()
        for one in overdue:
            with self._engine.begin() as db:
                self._expire(db, one)

    def _expire(self, db: Connection, pool_id: int) -> None:
        row, season, draft = self._open_draft(db, pool_id)
        now = self._now()
        if row.status != "live" or row.turn_ends_at > now:
            return  # someone else got here first
        if now - row.turn_ends_at <= SERVER_WAS_AWAY:
            draft = draft.skip()
            self._append(db, pool_id, draft)
            if draft.nobody_is_picking:
                self._pause(db, pool_id, season, "nobody-picking")
                return
        self._save(db, pool_id, status="live", turn_ends_at=now + _timer(season))

    def _open_draft(self, db: Connection, pool_id: int) -> tuple[Row[Any], Season, Draft]:
        """The Draft as it is now, held until this transaction ends. Must come before any read:
        SQLite has no SELECT ... FOR UPDATE, so a write that changes nothing takes the lock."""
        db.execute(
            update(drafts).where(drafts.c.pool_id == pool_id).values(version=drafts.c.version)
        )
        pool = self._pool(db, pool_id)
        row = db.execute(select(drafts).where(drafts.c.pool_id == pool_id)).first()
        if row is None:
            raise DraftError("not-started", "This draft hasn't started.")
        season = self._season(db, pool.season_id)
        return row, season, self._draft(db, season, pool)

    def _draft(self, db: Connection, season: Season, pool: Pool) -> Draft:
        drafted_with = select(drafts.c.roster_size).where(drafts.c.pool_id == pool.id)
        rules = DraftRules(
            order=tuple(s.slot_id for s in pool.order),
            roster_size=db.execute(drafted_with).scalar_one(),
            point_budget=season.settings.point_budget,
            pool=self._draftable(db, season.id),
            tera_captains=season.settings.tera_captains,
            tera_budget=season.settings.tera_budget,
        )
        captains = {
            (r.slot_id, r.species_id)
            for r in db.execute(select(tera_captains).where(tera_captains.c.pool_id == pool.id))
        }
        rows = db.execute(
            select(draft_events)
            .where(draft_events.c.pool_id == pool.id)
            .order_by(draft_events.c.seq)
        )
        events: list[Event] = [
            Pick(r.slot_id, r.species_id, r.points, (r.slot_id, r.species_id) in captains)
            if r.species_id
            else Skip(r.slot_id)
            for r in rows
        ]
        return Draft(rules, events)

    def _draftable(self, db: Connection, season_id: int) -> dict[str, Draftable]:
        rows = db.execute(
            select(tier_entries.c.species_id, tier_entries.c.points, tier_entries.c.tera_points)
            .where(tier_entries.c.season_id == season_id)
            .where(tier_entries.c.points.is_not(None))
            .where(tier_entries.c.banned.is_(False))
        )
        numbers = self._format.dex_number
        return {
            r.species_id: Draftable(r.points, str(numbers[r.species_id]), r.tera_points)
            for r in rows
            if r.species_id in numbers
        }

    def _append(self, db: Connection, pool_id: int, draft: Draft) -> None:
        event = draft.events[-1]
        db.execute(
            insert(draft_events).values(
                pool_id=pool_id,
                seq=len(draft.events) - 1,
                slot_id=event.slot_id,
                species_id=event.species_id if isinstance(event, Pick) else None,
                points=event.points if isinstance(event, Pick) else None,
                at=self._now(),
            )
        )
        if isinstance(event, Pick) and event.captain:
            db.execute(
                insert(tera_captains).values(
                    pool_id=pool_id, slot_id=event.slot_id, species_id=event.species_id
                )
            )

    def _pause(self, db: Connection, pool_id: int, season: Season, reason: str) -> None:
        self._save(
            db,
            pool_id,
            status="paused",
            seconds_left=season.settings.pick_timer_seconds,
            pause_reason=reason,
        )

    @staticmethod
    def _save(
        db: Connection,
        pool_id: int,
        *,
        status: str,
        turn_ends_at: datetime | None = None,
        seconds_left: int | None = None,
        pause_reason: str | None = None,
    ) -> None:
        db.execute(
            update(drafts)
            .where(drafts.c.pool_id == pool_id)
            .values(
                status=status,
                version=drafts.c.version + 1,
                turn_ends_at=turn_ends_at,
                seconds_left=seconds_left,
                pause_reason=pause_reason,
            )
        )

    # --- Planner boards -------------------------------------------------------------------------

    def boards(self, season_id: int, slot_id: int) -> list[Board]:
        with self._engine.connect() as db:
            rows = db.execute(
                select(planner_boards)
                .where(planner_boards.c.season_id == season_id)
                .where(planner_boards.c.slot_id == slot_id)
                .order_by(planner_boards.c.id)
            ).all()
        return [Board(r.id, r.name, list(r.species), list(r.tera_captains)) for r in rows]

    def save_board(
        self,
        season_id: int,
        slot_id: int,
        name: str,
        species: Sequence[str],
        captains: Sequence[str] = (),
        board_id: int | None = None,
    ) -> Board:
        """Save a new board, or over one of this Coach Slot's own. It's a plan, so nothing checks
        that the Draft would allow it: the site says so, and prices can change afterwards."""
        if len(set(species)) != len(species) or not set(species) <= self._format.species.keys():
            raise SeasonError("unknown-pokemon", "That board has a Pokémon we don't know.")
        if len(set(captains)) != len(captains) or not set(captains) <= set(species):
            raise SeasonError("not-on-board", "Tera Captains have to be on the board.")
        values = {
            "name": name,
            "species": list(species),
            "tera_captains": list(captains),
            "updated_at": self._now(),
        }
        with self._engine.begin() as db:
            if board_id is not None:
                saved = db.execute(
                    update(planner_boards)
                    .where(planner_boards.c.id == board_id)
                    .where(planner_boards.c.season_id == season_id)
                    .where(planner_boards.c.slot_id == slot_id)
                    .values(**values)
                )
                if saved.rowcount != 1:
                    raise SeasonError("unknown-board", "That board isn't there any more.")
                return Board(board_id, name, list(species), list(captains))
            count = db.execute(
                select(func.count())
                .select_from(planner_boards)
                .where(planner_boards.c.season_id == season_id)
                .where(planner_boards.c.slot_id == slot_id)
            ).scalar_one()
            if count >= MOST_BOARDS:
                raise SeasonError("too-many-boards", f"You can keep {MOST_BOARDS} boards.")
            new_id = _inserted(
                db, insert(planner_boards).values(season_id=season_id, slot_id=slot_id, **values)
            )
        return Board(new_id, name, list(species), list(captains))

    def delete_board(self, season_id: int, slot_id: int, board_id: int) -> None:
        with self._engine.begin() as db:
            db.execute(
                planner_boards.delete()
                .where(planner_boards.c.id == board_id)
                .where(planner_boards.c.season_id == season_id)
                .where(planner_boards.c.slot_id == slot_id)
            )

    # --- Helpers --------------------------------------------------------------------------------

    @staticmethod
    def _lock_season(db: Connection, season_id: int) -> None:
        """Make other setup changes, and Drafts starting, wait for this one (see `_open_draft`)."""
        db.execute(update(seasons).where(seasons.c.id == season_id).values(name=seasons.c.name))

    def _lock_waiting_pool(self, db: Connection, pool_id: int) -> Pool:
        """Hold a Pool whose Draft hasn't started, with its Season."""
        its_season = select(pools.c.season_id).where(pools.c.id == pool_id)
        db.execute(update(seasons).where(seasons.c.id.in_(its_season)).values(name=seasons.c.name))
        pool = self._pool(db, pool_id)
        if pool.draft_status != "waiting":
            raise _started("This pool's coaches and order are")
        return pool

    @staticmethod
    def _season_row(db: Connection, season_id: int) -> Row[Any]:
        row = db.execute(select(seasons).where(seasons.c.id == season_id)).first()
        if row is None:
            raise SeasonError("unknown-season", "No such season.")
        return row

    def _season(self, db: Connection, season_id: int) -> Season:
        row = self._season_row(db, season_id)
        ids = db.execute(
            select(pools.c.id).where(pools.c.season_id == season_id).order_by(pools.c.id)
        )
        return Season(
            id=row.id,
            league_id=row.league_id,
            name=row.name,
            format_id=row.format_id,
            format_name=self._format.name,
            settings=_settings(row),
            tier_list_source=row.tier_list_source,
            pools=tuple(self._pool(db, i) for i in ids.scalars().all()),
            sign_ups=self._sign_ups(db, season_id),
        )

    @staticmethod
    def _sign_ups(db: Connection, season_id: int) -> tuple[PoolSlot, ...]:
        rows = db.execute(
            select(slots.c.id, slots.c.label, coaches.c.display_name)
            .join(sign_ups, slots.c.id == sign_ups.c.slot_id)
            .outerjoin(coaches, coaches.c.id == slots.c.coach_id)
            .where(sign_ups.c.season_id == season_id)
            .order_by(sign_ups.c.at, slots.c.id)
        )
        return tuple(PoolSlot(r.id, r.label, r.display_name) for r in rows)

    @staticmethod
    def _pool(db: Connection, pool_id: int) -> Pool:
        row = db.execute(
            select(pools, drafts.c.status)
            .outerjoin(drafts, drafts.c.pool_id == pools.c.id)
            .where(pools.c.id == pool_id)
        ).first()
        if row is None:
            raise SeasonError("unknown-pool", "No such pool.")
        members = db.execute(
            select(slots.c.id, slots.c.label, coaches.c.display_name)
            .join(pool_slots, pool_slots.c.slot_id == slots.c.id)
            .outerjoin(coaches, coaches.c.id == slots.c.coach_id)
            .where(pool_slots.c.pool_id == pool_id)
            .order_by(pool_slots.c.position)
        )
        return Pool(
            id=row.id,
            season_id=row.season_id,
            name=row.name,
            draft_at=row.draft_at,
            draft_status=row.status or "waiting",
            order=tuple(PoolSlot(m.id, m.label, m.display_name) for m in members),
        )


def _read_price(values: Sequence[str]) -> Price | None:
    """The values after a Pokémon's name in a pasted Tier List, or None if they make no sense:

    - "17": 17 points, as a Tera Captain too
    - "9, 13": 9 points, or 13 as a Tera Captain
    - "17, -" or "17," (an empty cell): 17 points, and it can't be a Tera Captain
    - "ban": nobody can draft it
    """
    points, *tera = [v.strip().lower() for v in values] or [""]
    if points in ("ban", "banned"):
        return Price(None, None, banned=True)
    if len(tera) > 1 or not _is_points(points):
        return None
    if not tera:
        return Price(int(points), int(points))
    if tera[0] in ("", "-", "–", "—"):  # noqa: RUF001
        return Price(int(points), None)
    return Price(int(points), int(tera[0])) if _is_points(tera[0]) else None


def _is_points(value: str) -> bool:
    return value.isascii() and value.isdigit() and int(value) <= 999


def _started(what: str) -> SeasonError:
    return SeasonError("draft-started", f"{what} fixed once a draft has started.")


def _fixed(what: str) -> SeasonError:
    return SeasonError("draft-started", f"{what} fixed until every pool's draft is finished.")


def _timer(season: Season) -> timedelta:
    return timedelta(seconds=season.settings.pick_timer_seconds)


def _columns(settings: SeasonSettings) -> dict[str, Any]:
    return {f.name: getattr(settings, f.name) for f in fields(settings)}


def _settings(row: Row[Any]) -> SeasonSettings:
    return SeasonSettings(**{f.name: getattr(row, f.name) for f in fields(SeasonSettings)})


def _trade(row: Row[Any]) -> Trade:
    return Trade(row.slot_id, row.dropped, row.added, row.points)


def _captain_change(row: Row[Any]) -> CaptainChange:
    return CaptainChange(row.slot_id, row.dropped, row.added, row.by_trade)


def _inserted(db: Connection, statement: Any) -> int:
    key = db.execute(statement).inserted_primary_key
    assert key is not None
    return int(key[0])
