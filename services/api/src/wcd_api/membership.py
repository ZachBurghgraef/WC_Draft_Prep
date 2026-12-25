"""Who is asking, for routes that belong to a League or a Season. Someone from another League is
told it doesn't exist."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, HTTPException

from wcd_api.access.routes import CurrentCoach, require_admin
from wcd_api.season.routes import Seasons, refusing
from wcd_api.season.store import Season, slot_in_league


@dataclass(frozen=True)
class LeagueMember:
    league_id: int
    slot_id: int
    is_admin: bool


@dataclass(frozen=True)
class SeasonMember:
    season: Season
    slot_id: int
    is_admin: bool


def league_member(league_id: int, coach: CurrentCoach) -> LeagueMember:
    slot = slot_in_league(coach, league_id)
    if slot is None:
        raise HTTPException(404, {"code": "unknown-league", "message": "No such league."})
    return LeagueMember(league_id, slot, coach.is_admin_of(league_id))


def league_admin(league_id: int, coach: CurrentCoach) -> LeagueMember:
    member = league_member(league_id, coach)
    require_admin(coach, league_id)
    return member


def season_member(season_id: int, coach: CurrentCoach, store: Seasons) -> SeasonMember:
    with refusing():
        season = store.season(season_id)
    slot = slot_in_league(coach, season.league_id)
    if slot is None:
        raise HTTPException(404, {"code": "unknown-season", "message": "No such season."})
    return SeasonMember(season, slot, coach.is_admin_of(season.league_id))


def season_admin(season_id: int, coach: CurrentCoach, store: Seasons) -> SeasonMember:
    member = season_member(season_id, coach, store)
    require_admin(coach, member.season.league_id)
    return member


InLeague = Annotated[LeagueMember, Depends(league_member)]
LeagueAdmin = Annotated[LeagueMember, Depends(league_admin)]
InSeason = Annotated[SeasonMember, Depends(season_member)]
SeasonAdmin = Annotated[SeasonMember, Depends(season_admin)]
