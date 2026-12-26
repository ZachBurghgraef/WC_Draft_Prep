"""A Season's Schedule and results in the database. Who may see a hidden week is decided here, so no
page can show one by mistake. The rules themselves are in `rules.py`; a Battle that decides a Match
is saved in `battles/store.py`."""

from __future__ import annotations

from collections.abc import Callable, Iterable, Sequence
from contextlib import suppress
from dataclasses import dataclass
from datetime import UTC, date, datetime
from itertools import pairwise
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import Connection, Engine, Row, delete, func, insert, select, update

from wcd_api.access.store import Clock, utc_now
from wcd_api.battles.tables import battles
from wcd_api.schedule.rules import (
    FORFEIT_DIFFERENTIAL,
    MATCH_LENGTH,
    MATCH_WINDOW,
    Forfeited,
    MatchResult,
    Pairing,
    PlayAt,
    Postpone,
    TimeRange,
    deadline,
    is_hidden,
    is_secret,
    joined,
    may_forfeit,
    settle_time,
    week_end,
)
from wcd_api.schedule.tables import (
    arrivals,
    availabilities,
    late_notices,
    match_offers,
    matches,
    no_shows,
    postponements,
    weeks,
)
from wcd_api.season.store import Season
from wcd_api.season.tables import seasons

# How often the Match in the same query was postponed.
TIMES_POSTPONED = (
    select(func.count())
    .where(postponements.c.match_id == matches.c.id)
    .correlate(matches)
    .scalar_subquery()
    .label("postponed")
)


class ScheduleError(Exception):
    """A refused change. `code` is stable; the message is written for the person."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class PlannedMatch:
    pairing: Pairing
    match_id: int | None = None  # one that's on the Schedule already


@dataclass(frozen=True)
class PlannedWeek:
    kind: str
    starts_on: date
    matches: tuple[PlannedMatch, ...]


@dataclass(frozen=True)
class Result:
    result: str  # as in `tables.matches`
    winner_slot_id: int | None
    margin: int


@dataclass(frozen=True)
class Offer:
    """What one Coach suggested to the other."""

    slot_id: int
    plays_at: datetime | None  # none: a Postponement


@dataclass(frozen=True)
class Match:
    id: int
    slot_a_id: int
    slot_b_id: int
    plays_at: datetime | None
    postponements: int
    result: Result | None
    battle_id: int | None
    offer: Offer | None  # only for the two Coaches
    late: tuple[int, ...]  # who said they'll be late or can't make it; not for other Coaches
    may_forfeit: bool


@dataclass(frozen=True)
class Alert:
    """A Match nobody has decided that an Admin should look at."""

    match_id: int
    kind: str  # "no-show" | "may-force-forfeit" | "unplayed-after-catch-up"
    slot_ids: tuple[int, ...]


@dataclass(frozen=True)
class Week:
    number: int
    kind: str
    starts_on: date
    deadline: datetime
    ends_at: datetime
    current: bool
    hidden: bool
    matches: tuple[Match, ...]


class ScheduleStore:
    def __init__(self, engine: Engine, *, clock: Clock = utc_now) -> None:
        self._engine = engine
        self._now = clock

    def weeks(self, season: Season, slot_id: int, *, see_hidden: bool) -> list[Week]:
        """In order, as this Coach may see it. A Rivalry Week that hasn't begun has only the Matches
        postponed into it, unless `see_hidden`."""
        s = season.settings
        today = self._now().astimezone(ZoneInfo(s.deadline_zone)).date()
        of_season = matches.c.week_id.in_(select(weeks.c.id).where(weeks.c.season_id == season.id))
        with self._engine.connect() as db:
            found = db.execute(
                select(weeks).where(weeks.c.season_id == season.id).order_by(weeks.c.number)
            ).all()
            played = db.execute(select(matches).where(of_season).order_by(matches.c.id)).all()
            ids = select(matches.c.id).where(of_season)
            moved = _pairs(
                db.execute(
                    select(postponements.c.match_id, func.count())
                    .where(postponements.c.match_id.in_(ids))
                    .group_by(postponements.c.match_id)
                )
            )
            offers = {
                o.match_id: Offer(o.slot_id, o.plays_at)
                for o in db.execute(select(match_offers).where(match_offers.c.match_id.in_(ids)))
            }
            late: dict[int, list[int]] = {}
            for n in db.execute(select(late_notices).where(late_notices.c.match_id.in_(ids))):
                late.setdefault(n.match_id, []).append(n.slot_id)
            # A Forfeit entered after a Battle was played doesn't count it.
            battle = _pairs(
                db.execute(
                    select(battles.c.match_id, battles.c.id)
                    .join(matches, matches.c.id == battles.c.match_id)
                    .where(battles.c.match_id.in_(ids))
                    .where(matches.c.result.in_(("battle", "admin")))
                )
            )
        current = max((w.number for w in found if w.starts_on <= today), default=None)
        ends = _ends(season, found)
        schedule = []
        for w in found:
            hidden = is_hidden(w.kind, w.starts_on, s.deadline_zone, self._now())
            due = _deadline(season, w.starts_on)
            schedule.append(
                Week(
                    number=w.number,
                    kind=w.kind,
                    starts_on=w.starts_on,
                    deadline=due,
                    ends_at=ends[w.id],
                    current=w.number == current,
                    hidden=hidden,
                    matches=tuple(
                        Match(
                            id=m.id,
                            slot_a_id=m.slot_a_id,
                            slot_b_id=m.slot_b_id,
                            plays_at=m.plays_at,
                            postponements=moved.get(m.id, 0),
                            result=_result(m),
                            battle_id=battle.get(m.id),
                            offer=offers.get(m.id)
                            if m.result is None and slot_id in (m.slot_a_id, m.slot_b_id)
                            else None,
                            late=tuple(late.get(m.id, ()))
                            if m.result is None
                            and (see_hidden or slot_id in (m.slot_a_id, m.slot_b_id))
                            else (),
                            may_forfeit=m.result is not None
                            or may_forfeit(
                                moved.get(m.id, 0),
                                has_time=m.plays_at is not None,
                                deadline_passed=due <= self._now(),
                            ),
                        )
                        for m in played
                        if m.week_id == w.id and (see_hidden or not hidden or m.id in moved)
                    ),
                )
            )
        return schedule

    def results(self, season_id: int) -> list[MatchResult]:
        """Every decided Match of the Season, for `rules.standings`."""
        with self._engine.connect() as db:
            rows = db.execute(
                select(matches)
                .join(weeks, weeks.c.id == matches.c.week_id)
                .where(weeks.c.season_id == season_id)
                .where(matches.c.result.is_not(None))
                .order_by(matches.c.id)
            ).all()
        return [
            MatchResult(Pairing(m.slot_a_id, m.slot_b_id), r.result, r.winner_slot_id, r.margin)  # type: ignore[arg-type]  # the table's own values
            for m in rows
            if (r := _result(m))
        ]

    # --- For the two Coaches --------------------------------------------------------------------

    def suggest_time(self, season: Season, match_id: int, slot_id: int, at: datetime) -> None:
        """Agree to this time if the other Coach suggested it, or else suggest it to them."""
        with self._engine.begin() as db:
            m = self._to_play(db, season, match_id, slot_id)
            if at <= self._now():
                raise ScheduleError("time-passed", "Choose a time that hasn't passed yet.")
            if self._offer(db, m, slot_id, at):
                self._play_at(db, match_id, at)

    def running_late(self, season: Season, match_id: int, slot_id: int) -> None:
        """Say you'll be late or can't make it, so missing the Match isn't a No-show."""
        with self._engine.begin() as db:
            m = self._to_play(db, season, match_id, slot_id)
            if m.plays_at is None:
                raise ScheduleError("no-time", "That match has no agreed time.")
            this = (late_notices.c.match_id == match_id) & (late_notices.c.slot_id == slot_id)
            db.execute(delete(late_notices).where(this))
            db.execute(
                insert(late_notices).values(match_id=match_id, slot_id=slot_id, at=self._now())
            )

    def suggest_postponing(self, season: Season, match_id: int, slot_id: int) -> None:
        """Postpone the Match if the other Coach suggested it, or else suggest it to them."""
        with self._engine.begin() as db:
            m = self._to_play(db, season, match_id, slot_id)
            if _deadline(season, m.starts_on) <= self._now():
                raise ScheduleError(
                    "deadline-passed",
                    "The deadline for postponing it has passed. An admin still can.",
                )
            self._week_after(db, season, m)  # refuse now, not when the other Coach agrees
            if self._offer(db, m, slot_id, None):
                self._postpone(db, season, m, "agreed")

    def drop_offer(self, season: Season, match_id: int, slot_id: int) -> None:
        """Turn down the other Coach's suggestion, or take back your own."""
        with self._engine.begin() as db:
            self._to_play(db, season, match_id, slot_id)
            db.execute(delete(match_offers).where(match_offers.c.match_id == match_id))

    @staticmethod
    def _play_at(db: Connection, match_id: int, at: datetime | None) -> None:
        """Set the agreed time. Who came or gave notice was about the old one."""
        db.execute(update(matches).where(matches.c.id == match_id).values(plays_at=at))
        for table in (match_offers, late_notices, arrivals):
            db.execute(delete(table).where(table.c.match_id == match_id))

    def _to_play(self, db: Connection, season: Season, match_id: int, slot_id: int) -> Row[Any]:
        m = self._open_match(db, season, match_id, as_admin=False)
        if slot_id not in (m.slot_a_id, m.slot_b_id):
            raise ScheduleError("not-your-match", "Only the two coaches can do that.")
        if m.result is not None:
            raise ScheduleError("already-decided", "That match already has a result.")
        return m

    def _offer(
        self, db: Connection, match: Row[Any], slot_id: int, plays_at: datetime | None
    ) -> bool:
        """Whether the other Coach had suggested the same, so it's agreed. If not, it's now this
        Coach's suggestion."""
        waiting = db.execute(
            select(match_offers).where(match_offers.c.match_id == match.id)
        ).first()
        db.execute(delete(match_offers).where(match_offers.c.match_id == match.id))
        if waiting and waiting.slot_id != slot_id and waiting.plays_at == plays_at:
            return True
        db.execute(
            insert(match_offers).values(
                match_id=match.id, slot_id=slot_id, plays_at=plays_at, at=self._now()
            )
        )
        return False

    # --- Availability ---------------------------------------------------------------------------

    def availability(self, season: Season, number: int, slot_id: int) -> list[TimeRange] | None:
        """When this Coach said they're free that week. None: they haven't said."""
        with self._engine.connect() as db:
            week, _ = self._week(db, season, number)
            return _times(db, week.id).get(slot_id)

    def enter_availability(
        self, season: Season, number: int, slot_id: int, times: Sequence[TimeRange]
    ) -> None:
        """Say when this Coach is free, in what's left of the week after its Weekly Deadline. No
        times at all means they can't play that week."""
        with self._engine.begin() as db:
            self._lock(db, season)
            week, ends_at = self._week(db, season, number)
            due = _deadline(season, week.starts_on)
            if due <= self._now():
                raise ScheduleError("deadline-passed", "The deadline for that week has passed.")
            if any(t.start < due or t.end > ends_at for t in times):
                raise ScheduleError(
                    "outside-week", "Choose times between that week's deadline and its end."
                )
            mine = (availabilities.c.week_id == week.id) & (availabilities.c.slot_id == slot_id)
            db.execute(delete(availabilities).where(mine))
            db.execute(
                insert(availabilities).values(
                    week_id=week.id,
                    slot_id=slot_id,
                    times=[
                        [t.start.astimezone(UTC).isoformat(), t.end.astimezone(UTC).isoformat()]
                        for t in joined(times)
                    ],
                    entered_at=self._now(),
                )
            )

    def _week(self, db: Connection, season: Season, number: int) -> tuple[Row[Any], datetime]:
        """That week, and when it ends."""
        found = db.execute(
            select(weeks).where(weeks.c.season_id == season.id).order_by(weeks.c.number)
        ).all()
        for w in found:
            if w.number == number:
                return w, _ends(season, found)[w.id]
        raise ScheduleError("unknown-week", "No such week.")

    def settle_deadlines(self, season_of: Callable[[int], Season]) -> None:
        """For each week whose Weekly Deadline passed since the last time: agree a time for every
        Match that has none, or postpone it, or record a Forfeit. Then forget the Availability of
        weeks that are over."""
        with self._engine.connect() as db:
            season_ids = db.execute(select(weeks.c.season_id).distinct()).scalars().all()
        for season in map(season_of, season_ids):
            with self._engine.begin() as db:
                self._lock(db, season)
                now = self._now()
                this = seasons.c.id == season.id
                since = db.execute(select(seasons.c.settled_until).where(this)).scalar_one()
                db.execute(update(seasons).where(this).values(settled_until=now))
                found = db.execute(select(weeks).where(weeks.c.season_id == season.id)).all()
                ends = _ends(season, found)
                for w in found:
                    if ends[w.id] <= now:
                        db.execute(delete(availabilities).where(availabilities.c.week_id == w.id))
                        continue
                    due = _deadline(season, w.starts_on)
                    # A week with no time left after its deadline gives nobody a chance to answer.
                    if (
                        since is not None
                        and since < due <= now
                        and due + MATCH_LENGTH <= ends[w.id]
                    ):
                        self._settle(db, season, w, now)

    def _settle(self, db: Connection, season: Season, week: Row[Any], now: datetime) -> None:
        """What the Weekly Deadline does to each Match of this week that has no time yet."""
        entered = _times(db, week.id)
        undecided = db.execute(
            select(matches, weeks.c.number)
            .join(weeks, weeks.c.id == matches.c.week_id)
            .where(weeks.c.season_id == season.id)
            .where(matches.c.result.is_(None))
            .order_by(matches.c.id)
        ).all()
        agreed = [
            (slot, m.plays_at)
            for m in undecided
            if m.plays_at is not None
            for slot in (m.slot_a_id, m.slot_b_id)
        ]
        for m in undecided:
            if m.week_id != week.id or m.plays_at is not None:
                continue
            offer = db.execute(select(match_offers).where(match_offers.c.match_id == m.id)).first()
            free = dict(entered)
            if offer is not None and offer.plays_at is not None:
                # Suggesting a time says when you can play too, if it's all you said.
                suggested = TimeRange(offer.plays_at, offer.plays_at + MATCH_LENGTH)
                free.setdefault(offer.slot_id, [suggested])
            pair = (m.slot_a_id, m.slot_b_id)
            settled = settle_time(
                Pairing(*pair),
                free.get(m.slot_a_id),
                free.get(m.slot_b_id),
                now=now,
                busy=[at for slot, at in agreed if slot in pair],
            )
            this = matches.c.id == m.id
            match settled:
                case PlayAt(at):
                    self._play_at(db, m.id, at)
                    agreed += [(slot, at) for slot in pair]
                case Forfeited(absent):
                    present = [slot for slot in pair if slot not in absent]
                    db.execute(
                        update(matches)
                        .where(this)
                        .values(
                            result="forfeit" if present else "double-forfeit",
                            winner_slot_id=present[0] if present else None,
                            decided_at=now,
                        )
                    )
                case Postpone():
                    # With no week left to go to, it stays where it is for an Admin to decide.
                    with suppress(ScheduleError):
                        self._postpone(db, season, m, "no-overlap")

    # --- Postponing -----------------------------------------------------------------------------

    def postpone_missed(self, season_of: Callable[[int], Season]) -> None:
        """Postpone every Match that wasn't played in its Match Window, and note who didn't come.
        One with no week left to go to stays where it is, for an Admin to decide."""
        missed = (
            select(matches, weeks.c.season_id, weeks.c.number, weeks.c.starts_on)
            .join(weeks, weeks.c.id == matches.c.week_id)
            .where(matches.c.result.is_(None))
            .where(matches.c.plays_at < self._now() - MATCH_WINDOW)
        )
        with self._engine.connect() as db:
            season_ids = {m.season_id for m in db.execute(missed)}
        for season in map(season_of, season_ids):
            with self._engine.begin() as db:
                self._lock(db, season)  # so a Battle that just ended isn't overlooked
                for m in db.execute(missed.where(weeks.c.season_id == season.id)).all():
                    self._note_no_shows(db, m)
                    with suppress(ScheduleError):
                        self._postpone(db, season, m, "window-missed")

    def _postpone(self, db: Connection, season: Season, match: Row[Any], reason: str) -> None:
        to = self._week_after(db, season, match)
        db.execute(
            insert(postponements).values(
                match_id=match.id, from_week_id=match.week_id, reason=reason, at=self._now()
            )
        )
        db.execute(update(matches).where(matches.c.id == match.id).values(week_id=to))
        self._play_at(db, match.id, None)

    @staticmethod
    def _note_no_shows(db: Connection, match: Row[Any]) -> None:
        absent = {match.slot_a_id, match.slot_b_id}
        for table in (arrivals, late_notices):
            came = select(table.c.slot_id).where(table.c.match_id == match.id)
            absent -= set(db.execute(came).scalars())
        known = (
            select(no_shows.c.slot_id)
            .where(no_shows.c.match_id == match.id)
            .where(no_shows.c.plays_at == match.plays_at)
        )
        # One with no week to go to is seen again every minute.
        for slot in absent - set(db.execute(known).scalars()):
            db.execute(
                insert(no_shows).values(match_id=match.id, slot_id=slot, plays_at=match.plays_at)
            )

    def _week_after(self, db: Connection, season: Season, match: Row[Any]) -> int:
        """The next week that isn't over."""
        later = db.execute(
            select(weeks)
            .where(weeks.c.season_id == season.id)
            .where(weeks.c.number > match.number)
            .order_by(weeks.c.number)
        )
        for w in later:
            if _deadline(season, w.starts_on) > self._now():
                return int(w.id)
        raise ScheduleError("no-later-week", "There's no later week to move that match to.")

    @staticmethod
    def _lock(db: Connection, season: Season) -> None:
        """Writing first holds the database, so no Battle can decide a Match halfway through."""
        db.execute(
            update(weeks).where(weeks.c.season_id == season.id).values(season_id=weeks.c.season_id)
        )

    # --- For Admins -----------------------------------------------------------------------------

    def save(self, season: Season, planned: Sequence[PlannedWeek]) -> None:
        """Make this the Season's Schedule, the first week being week 1. Matches named by id keep
        their time and result, whichever week they're in now. All or nothing."""
        _check_weeks(planned)
        of_season = weeks.c.season_id == season.id
        in_a_pool = {s.slot_id for pool in season.pools for s in pool.order}
        with self._engine.begin() as db:
            self._lock(db, season)
            week_ids = _pairs(db.execute(select(weeks.c.number, weeks.c.id).where(of_season)))
            before = {
                m.id: m
                for m in db.execute(
                    select(matches).where(matches.c.week_id.in_(week_ids.values()))
                ).all()
            }
            kept: set[int] = set()
            for number, week in enumerate(planned, start=1):
                about = {"kind": week.kind, "starts_on": week.starts_on}
                if number in week_ids:
                    # What a Coach entered was about the old days.
                    db.execute(
                        delete(availabilities)
                        .where(availabilities.c.week_id == week_ids[number])
                        .where(
                            select(weeks.c.starts_on)
                            .where(weeks.c.id == week_ids[number])
                            .scalar_subquery()
                            != week.starts_on
                        )
                    )
                    db.execute(update(weeks).where(weeks.c.id == week_ids[number]).values(**about))
                else:
                    key = db.execute(
                        insert(weeks).values(season_id=season.id, number=number, **about)
                    ).inserted_primary_key
                    assert key is not None
                    week_ids[number] = key[0]
                for planned_match in week.matches:
                    a, b = planned_match.pairing.slot_a_id, planned_match.pairing.slot_b_id
                    old = None
                    if planned_match.match_id is not None:
                        old = before.get(planned_match.match_id)
                        if old is None or old.id in kept:
                            raise ScheduleError(
                                "schedule-changed",
                                "The schedule has changed since you opened it. Reload the page.",
                            )
                    if old is not None and {old.slot_a_id, old.slot_b_id} == {a, b}:
                        kept.add(old.id)
                        db.execute(
                            update(matches)
                            .where(matches.c.id == old.id)
                            .values(week_id=week_ids[number])
                        )
                        continue
                    if not {a, b} <= in_a_pool:
                        raise ScheduleError(
                            "not-in-a-pool", "Only coaches in one of the season's pools can play."
                        )
                    db.execute(
                        insert(matches).values(week_id=week_ids[number], slot_a_id=a, slot_b_id=b)
                    )
            gone = before.keys() - kept
            if any(before[m].result is not None for m in gone):
                raise ScheduleError(
                    "already-decided",
                    "A match that has a result can't be removed. Clear its result first.",
                )
            _delete_matches(db, gone)
            _delete_weeks(db, [id_ for n, id_ in week_ids.items() if n > len(planned)])

    def set_result(
        self,
        season: Season,
        match_id: int,
        result: str,
        winner_slot_id: int | None,
        margin: int | None,
    ) -> None:
        """Enter a Forfeit, or a result by hand. A Battle saved for the Match stays with it: its
        stats count unless the Match was forfeited."""
        with self._engine.begin() as db:
            m = self._open_match(db, season, match_id)
            if (winner_slot_id is None) != (result == "double-forfeit"):
                raise ScheduleError("wrong-winner", "Say who won, unless both forfeited.")
            if winner_slot_id is not None and winner_slot_id not in (m.slot_a_id, m.slot_b_id):
                raise ScheduleError("wrong-winner", "The winner has to be one of the two coaches.")
            if result == "admin" and margin is None:
                raise ScheduleError("no-margin", "Say how many Pokémon the winner had left.")
            if (
                result != "admin"
                and m.result is None
                and not may_forfeit(
                    m.postponed,
                    has_time=m.plays_at is not None,
                    deadline_passed=_deadline(season, m.starts_on) <= self._now(),
                )
            ):
                raise ScheduleError(
                    "too-early-to-forfeit",
                    "A match can be forfeited once it's been postponed three times, or if the "
                    "weekly deadline passes with no time agreed.",
                )
            db.execute(
                update(matches)
                .where(matches.c.id == match_id)
                .values(
                    result=result,
                    winner_slot_id=winner_slot_id,
                    margin=margin if result == "admin" else None,
                    decided_at=self._now(),
                )
            )

    def clear_result(self, season: Season, match_id: int) -> None:
        """The Match is still to be played. A Battle that decided it is kept, but for no Match."""
        with self._engine.begin() as db:
            self._open_match(db, season, match_id)
            self._play_at(db, match_id, None)
            db.execute(update(battles).where(battles.c.match_id == match_id).values(match_id=None))
            db.execute(
                update(matches)
                .where(matches.c.id == match_id)
                .values(result=None, winner_slot_id=None, margin=None, decided_at=None)
            )

    def alerts(self, season: Season) -> list[Alert]:
        """What an Admin should look at, in the Schedule's order. Deciding the Match ends them."""
        with self._engine.connect() as db:
            missed: dict[int, set[int]] = {}
            for n in db.execute(select(no_shows)):
                missed.setdefault(n.match_id, set()).add(n.slot_id)
        schedule = self.weeks(season, 0, see_hidden=True)
        found = []
        for week in schedule:
            over = week is schedule[-1] and week.ends_at <= self._now()
            for m in week.matches:
                if m.result is not None:
                    continue
                pair = (m.slot_a_id, m.slot_b_id)
                if absent := tuple(slot for slot in pair if slot in missed.get(m.id, ())):
                    found.append(Alert(m.id, "no-show", absent))
                if over:
                    found.append(Alert(m.id, "unplayed-after-catch-up", pair))
                elif m.may_forfeit:
                    found.append(Alert(m.id, "may-force-forfeit", pair))
        return found

    def postpone(self, season: Season, match_id: int) -> None:
        """Postpone a Match for its Coaches, also after the Weekly Deadline."""
        with self._engine.begin() as db:
            m = self._open_match(db, season, match_id)
            if m.result is not None:
                raise ScheduleError("already-decided", "That match already has a result.")
            self._postpone(db, season, m, "admin")

    def _open_match(
        self, db: Connection, season: Season, match_id: int, *, as_admin: bool = True
    ) -> Row[Any]:
        """A Match that isn't a secret, with its week, held until the transaction ends."""
        self._lock(db, season)
        m = db.execute(
            select(matches, weeks.c.number, weeks.c.kind, weeks.c.starts_on, TIMES_POSTPONED)
            .join(weeks, weeks.c.id == matches.c.week_id)
            .where(matches.c.id == match_id)
            .where(weeks.c.season_id == season.id)
        ).first()
        secret = m is not None and is_secret(
            m.kind,
            m.starts_on,
            season.settings.deadline_zone,
            self._now(),
            postponements=m.postponed,
        )
        if m is None or (secret and not as_admin):
            raise ScheduleError("unknown-match", "No such match.")
        if secret:
            # The standings would give it away.
            raise ScheduleError("hidden-match", "That match is hidden until its week starts.")
        return m


def _deadline(season: Season, starts_on: date) -> datetime:
    s = season.settings
    return deadline(starts_on, s.deadline_day, s.deadline_time, s.deadline_zone)


def _ends(season: Season, found: Sequence[Row[Any]]) -> dict[int, datetime]:
    """When each of the Season's weeks is over, by id."""
    starts = {w.number: w.starts_on for w in found}
    zone = season.settings.deadline_zone
    return {w.id: week_end(w.starts_on, starts.get(w.number + 1), zone) for w in found}


def _times(db: Connection, week_id: int) -> dict[int, list[TimeRange]]:
    """Every Coach's Availability for a week, by Coach Slot."""
    return {
        a.slot_id: [TimeRange(*map(datetime.fromisoformat, t)) for t in a.times]
        for a in db.execute(select(availabilities).where(availabilities.c.week_id == week_id))
    }


def _check_weeks(planned: Sequence[PlannedWeek]) -> None:
    for before, after in pairwise(planned):
        if after.starts_on <= before.starts_on:
            raise ScheduleError("weeks-out-of-order", "Each week has to start after the last one.")
        if before.kind == "catch-up":
            raise ScheduleError("catch-up-not-last", "The catch-up week has to be the last one.")
    for m in (m for week in planned for m in week.matches):
        if m.pairing.slot_a_id == m.pairing.slot_b_id:
            raise ScheduleError("same-coach", "A coach can't play themselves.")


def _delete_matches(db: Connection, ids: Iterable[int]) -> None:
    ids = list(ids)
    for table in (postponements, late_notices, match_offers, arrivals, no_shows):
        db.execute(delete(table).where(table.c.match_id.in_(ids)))
    db.execute(delete(matches).where(matches.c.id.in_(ids)))


def _delete_weeks(db: Connection, ids: Iterable[int]) -> None:
    ids = list(ids)
    if db.execute(select(postponements.c.id).where(postponements.c.from_week_id.in_(ids))).first():
        raise ScheduleError("week-in-use", "A match was postponed from a week you removed.")
    db.execute(delete(availabilities).where(availabilities.c.week_id.in_(ids)))
    db.execute(delete(weeks).where(weeks.c.id.in_(ids)))


def _pairs(rows: Iterable[Row[int, int]]) -> dict[int, int]:
    return {row[0]: row[1] for row in rows}


def _result(match: Row[Any]) -> Result | None:
    if match.result is None:
        return None
    margin = FORFEIT_DIFFERENTIAL if match.margin is None else match.margin
    return Result(match.result, match.winner_slot_id, margin)
