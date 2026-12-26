"""The Home calendar's Events and the History section (`.scratch/site-structure/spec.md`). Skeleton:
every route answers 501. Neither has a milestone yet.

- `GET  /leagues/{id}/events`     what Admins posted, plus Drafts, deadlines and agreed Match times
- `GET  /leagues/{id}/history`    past Seasons and their final standings
- `POST /admin/leagues/{id}/events`, `DELETE /admin/leagues/{id}/events/{event}`   Admins only
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy import Column, ForeignKey, Integer, String, Table, Text

from wcd_api.db import UtcDateTime, metadata
from wcd_api.membership import InLeague, LeagueAdmin
from wcd_api.not_built import NotBuiltYet
from wcd_api.schedule.routes import PoolStandings

router = APIRouter()

# Only what Admins post. The rest are worked out from the Season, so they can't fall out of date.
# Which Admin posted it isn't kept (ADR 0013).
events = Table(
    "event",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("league_id", ForeignKey("league.id"), nullable=False),
    Column("title", String(100), nullable=False),
    Column("body", Text, nullable=False),
    Column("at", UtcDateTime, nullable=False),
)


class EventBody(BaseModel):
    title: str = Field(min_length=1, max_length=100)
    body: str = Field(default="", max_length=2000)
    at: AwareDatetime


class EventOut(BaseModel):
    kind: Literal["post", "draft", "deadline", "match"]
    title: str
    body: str
    at: datetime
    event_id: int | None  # posts only
    pool_id: int | None
    match_id: int | None


class PastSeason(BaseModel):
    season_id: int
    name: str
    standings: list[PoolStandings]


@router.get("/leagues/{league_id}/events")
def upcoming_events(league_id: int, member: InLeague) -> list[EventOut]:
    raise NotBuiltYet("Events", "Home")


@router.get("/leagues/{league_id}/history")
def history(league_id: int, member: InLeague) -> list[PastSeason]:
    raise NotBuiltYet("History", "History")


@router.post("/admin/leagues/{league_id}/events", status_code=201)
def post_event(league_id: int, body: EventBody, admin: LeagueAdmin) -> EventOut:
    raise NotBuiltYet("Events", "Home")


@router.delete("/admin/leagues/{league_id}/events/{event_id}", status_code=204)
def delete_event(league_id: int, event_id: int, admin: LeagueAdmin) -> None:
    raise NotBuiltYet("Events", "Home")
