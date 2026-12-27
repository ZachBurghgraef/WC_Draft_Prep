"""HTTP routes for the Schedule, Matches and standings (M4).

Any Coach in the League:
- `GET  /seasons/{id}/schedule`       weeks and Matches, with agreed times
- `GET  /seasons/{id}/standings`      each Pool's table
- `GET  /leagues/{id}/unfinished-seasons`   older Seasons that still have Matches to play
- `GET/PUT /seasons/{id}/weeks/{number}/availability`   the signed-in Coach's own, and only theirs

The two Coaches in a Match:
- `PUT  /seasons/{id}/matches/{match}/time`       suggest a time, or agree to the other's
- `POST /seasons/{id}/matches/{match}/postpone`   the same, before the Weekly Deadline
- `DELETE /seasons/{id}/matches/{match}/offer`    turn a suggestion down, or take it back
- `POST /seasons/{id}/matches/{match}/late`       running late or can't make it, so not a No-show

Admins only:
- `GET  /admin/seasons/{id}/round-robin`   a starting point to edit; saves nothing
- `PUT  /admin/seasons/{id}/schedule`
- `GET  /admin/seasons/{id}/match-alerts`  No-shows and Matches that need a decision
- `PUT  /admin/seasons/{id}/matches/{match}/result`   a Forfeit, or a correction
- `DELETE /admin/seasons/{id}/matches/{match}/result`   it's still to be played
- `POST /admin/seasons/{id}/matches/{match}/postpone`   at any time, without the Coaches
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import asdict
from datetime import date, datetime
from functools import lru_cache
from itertools import zip_longest
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field, model_validator

from wcd_api.access.routes import get_engine
from wcd_api.membership import InLeague, InSeason, SeasonAdmin
from wcd_api.schedule.deciding import ScheduleError
from wcd_api.schedule.rules import Pairing, TimeRange, round_robin, standings
from wcd_api.schedule.store import PlannedMatch, PlannedWeek, ScheduleStore
from wcd_api.season.routes import SeasonName

router = APIRouter()


@lru_cache(maxsize=1)
def get_schedules() -> ScheduleStore:
    return ScheduleStore(get_engine())


Schedules = Annotated[ScheduleStore, Depends(get_schedules)]


@contextmanager
def refusing() -> Iterator[None]:
    """Turn a refused change into an answer the site can show."""
    try:
        yield
    except ScheduleError as err:
        status = 404 if err.code.startswith("unknown-") else 409
        raise HTTPException(status, {"code": err.code, "message": str(err)}) from None


WeekKind = Literal["regular", "rivalry", "catch-up"]
ResultKind = Literal["battle", "forfeit", "double-forfeit", "admin"]


class ResultOut(BaseModel):
    result: ResultKind
    winner_slot_id: int | None
    margin: int


class OfferOut(BaseModel):
    slot_id: int  # who suggested it
    plays_at: datetime | None  # null: a Postponement


class MatchOut(BaseModel):
    id: int
    slot_a_id: int
    slot_b_id: int
    plays_at: datetime | None
    postponements: int
    result: ResultOut | None
    battle_id: int | None
    offer: OfferOut | None  # waiting for an answer; only the two Coaches see it
    late: list[int]  # who said they'll be late or can't make it; the two Coaches and Admins see it
    may_forfeit: bool  # whether an Admin can enter a Forfeit now


class WeekOut(BaseModel):
    number: int
    kind: WeekKind
    starts_on: date
    deadline: datetime
    ends_at: datetime  # Availability is for between the deadline and this
    current: bool  # the week we're in; before the Season, none is
    # A Rivalry Week that hasn't begun: only Admins see more than the Matches postponed into it.
    hidden: bool
    matches: list[MatchOut]


class StandingOut(BaseModel):
    slot_id: int
    name: str
    rank: int  # Coaches who are level on everything share one
    wins: int
    losses: int
    differential: int


class PoolStandings(BaseModel):
    pool_id: int
    pool_name: str
    rows: list[StandingOut]  # best first


class TimeRangeBody(BaseModel):
    start: AwareDatetime
    end: AwareDatetime

    @model_validator(mode="after")
    def _forwards(self) -> TimeRangeBody:
        if self.end <= self.start:
            raise ValueError("A time range has to end after it starts.")
        return self


class AvailabilityBody(BaseModel):
    times: list[TimeRangeBody] = Field(max_length=100)  # empty: entered, but never free


class MatchTimeBody(BaseModel):
    plays_at: AwareDatetime


class PairingBody(BaseModel):
    slot_a_id: int
    slot_b_id: int


class PlannedMatchBody(PairingBody):
    match_id: int | None = None  # one on the Schedule already, to keep its time and result


class WeekBody(BaseModel):
    kind: WeekKind = "regular"
    starts_on: date
    matches: list[PlannedMatchBody] = Field(max_length=100)


class ScheduleBody(BaseModel):
    weeks: list[WeekBody] = Field(max_length=60)  # in order; the first is week 1


class ResultBody(BaseModel):
    result: Literal["forfeit", "double-forfeit", "admin"]
    winner_slot_id: int | None = None  # none in a Double Forfeit
    margin: Annotated[int, Field(ge=0, le=6)] | None = None  # Forfeits always count as 3


class MatchAlert(BaseModel):
    match_id: int
    kind: Literal["no-show", "may-force-forfeit", "unplayed-after-catch-up"]
    slot_ids: list[int]


@router.get("/leagues/{league_id}/unfinished-seasons")
def unfinished_seasons(league_id: int, member: InLeague, store: Schedules) -> list[SeasonName]:
    return [SeasonName(id=i, name=name) for i, name in store.unfinished_seasons(league_id)]


@router.get("/seasons/{season_id}/schedule")
def schedule(season_id: int, member: InSeason, store: Schedules) -> list[WeekOut]:
    weeks = store.weeks(member.season, member.slot_id, see_hidden=member.is_admin)
    return [WeekOut.model_validate(w, from_attributes=True) for w in weeks]


@router.get("/seasons/{season_id}/standings")
def season_standings(season_id: int, member: InSeason, store: Schedules) -> list[PoolStandings]:
    results = store.results(season_id)
    return [
        PoolStandings(
            pool_id=pool.id,
            pool_name=pool.name,
            rows=[
                StandingOut(name=names[s.slot_id], **asdict(s))
                for s in standings([c.slot_id for c in pool.order], results)
            ],
        )
        for pool in member.season.pools
        for names in [{c.slot_id: c.coach_name or c.label for c in pool.order}]
    ]


@router.get("/seasons/{season_id}/weeks/{number}/availability")
def my_availability(
    season_id: int, number: int, member: InSeason, store: Schedules
) -> AvailabilityBody | None:
    with refusing():
        times = store.availability(member.season, number, member.slot_id)
    if times is None:
        return None
    return AvailabilityBody(times=[TimeRangeBody(start=t.start, end=t.end) for t in times])


@router.put("/seasons/{season_id}/weeks/{number}/availability", status_code=204)
def enter_availability(
    season_id: int, number: int, body: AvailabilityBody, member: InSeason, store: Schedules
) -> None:
    times = [TimeRange(t.start, t.end) for t in body.times]
    with refusing():
        store.enter_availability(member.season, number, member.slot_id, times)


@router.put("/seasons/{season_id}/matches/{match_id}/time", status_code=204)
def suggest_time(
    season_id: int, match_id: int, body: MatchTimeBody, member: InSeason, store: Schedules
) -> None:
    with refusing():
        store.suggest_time(member.season, match_id, member.slot_id, body.plays_at)


@router.post("/seasons/{season_id}/matches/{match_id}/postpone", status_code=204)
def suggest_postponing(season_id: int, match_id: int, member: InSeason, store: Schedules) -> None:
    with refusing():
        store.suggest_postponing(member.season, match_id, member.slot_id)


@router.delete("/seasons/{season_id}/matches/{match_id}/offer", status_code=204)
def drop_offer(season_id: int, match_id: int, member: InSeason, store: Schedules) -> None:
    with refusing():
        store.drop_offer(member.season, match_id, member.slot_id)


@router.post("/seasons/{season_id}/matches/{match_id}/late", status_code=204)
def running_late(season_id: int, match_id: int, member: InSeason, store: Schedules) -> None:
    with refusing():
        store.running_late(member.season, match_id, member.slot_id)


@router.get("/admin/seasons/{season_id}/round-robin")
def suggest_round_robin(season_id: int, admin: SeasonAdmin) -> list[list[PairingBody]]:
    """One for each Pool, played side by side."""
    pools = [round_robin([s.slot_id for s in pool.order]) for pool in admin.season.pools]
    return [
        [PairingBody(**asdict(p)) for pairings in week for p in pairings]
        for week in zip_longest(*pools, fillvalue=())
    ]


@router.put("/admin/seasons/{season_id}/schedule", status_code=204)
def save_schedule(season_id: int, body: ScheduleBody, admin: SeasonAdmin, store: Schedules) -> None:
    planned = [
        PlannedWeek(
            w.kind,
            w.starts_on,
            tuple(PlannedMatch(Pairing(m.slot_a_id, m.slot_b_id), m.match_id) for m in w.matches),
        )
        for w in body.weeks
    ]
    with refusing():
        store.save(admin.season, planned)


@router.get("/admin/seasons/{season_id}/match-alerts")
def match_alerts(season_id: int, admin: SeasonAdmin, store: Schedules) -> list[MatchAlert]:
    alerts = store.alerts(admin.season)
    return [MatchAlert.model_validate(a, from_attributes=True) for a in alerts]


@router.put("/admin/seasons/{season_id}/matches/{match_id}/result", status_code=204)
def set_result(
    season_id: int, match_id: int, body: ResultBody, admin: SeasonAdmin, store: Schedules
) -> None:
    with refusing():
        store.set_result(admin.season, match_id, body.result, body.winner_slot_id, body.margin)


@router.delete("/admin/seasons/{season_id}/matches/{match_id}/result", status_code=204)
def clear_result(season_id: int, match_id: int, admin: SeasonAdmin, store: Schedules) -> None:
    with refusing():
        store.clear_result(admin.season, match_id)


@router.post("/admin/seasons/{season_id}/matches/{match_id}/postpone", status_code=204)
def postpone(season_id: int, match_id: int, admin: SeasonAdmin, store: Schedules) -> None:
    with refusing():
        store.postpone(admin.season, match_id)
