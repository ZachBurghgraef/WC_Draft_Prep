"""Who is asking. Every route that isn't public takes one of these, so a League's rules about who
may see what are checked before the route runs.

Someone from another League gets the same answer as for something that was never there, so nobody
can tell what other Leagues have. A Coach in the League who isn't an Admin is told so.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Header

from wcd_api.access.store import Coach, SlotInfo
from wcd_api.refusals import Refused
from wcd_api.season.store import Season
from wcd_api.stores import Seasons, Store


def bearer(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def current_coach(store: Store, authorization: Annotated[str | None, Header()] = None) -> Coach:
    """No valid session, no access."""
    token = bearer(authorization)
    coach = store.coach_for_session(token) if token else None
    if coach is None:
        raise Refused("signed-out", "Sign in first.")
    return coach


CurrentCoach = Annotated[Coach, Depends(current_coach)]


@dataclass(frozen=True)
class LeagueMember:
    coach: Coach
    league_id: int
    slot_id: int

    @property
    def is_admin(self) -> bool:
        return self.coach.is_admin_of(self.league_id)


@dataclass(frozen=True)
class SeasonMember(LeagueMember):
    season: Season


def _slot_in(coach: Coach, league_id: int, otherwise: Refused) -> int:
    """The Coach's own slot in this League. `otherwise` is what a made-up id would be told."""
    for slot in coach.slots:
        if slot.league_id == league_id:
            return slot.id
    raise otherwise


def _admins_only(coach: Coach, league_id: int) -> None:
    if not coach.is_admin_of(league_id):
        raise Refused("admins-only", "Only league admins can.")


def league_member(league_id: int, coach: CurrentCoach) -> LeagueMember:
    slot = _slot_in(coach, league_id, Refused("unknown-league", "No such league."))
    return LeagueMember(coach, league_id, slot)


def season_member(season_id: int, coach: CurrentCoach, store: Seasons) -> SeasonMember:
    season = store.season(season_id)
    slot = _slot_in(coach, season.league_id, Refused("unknown-season", "No such season."))
    return SeasonMember(coach, season.league_id, slot, season)


def pool_member(pool_id: int, coach: CurrentCoach, store: Seasons) -> SeasonMember:
    """Anyone in the Pool's League, whichever Pool they are in themselves."""
    season = store.season(store.pool(pool_id).season_id)
    slot = _slot_in(coach, season.league_id, Refused("unknown-pool", "No such pool."))
    return SeasonMember(coach, season.league_id, slot, season)


InLeague = Annotated[LeagueMember, Depends(league_member)]
InSeason = Annotated[SeasonMember, Depends(season_member)]
InPool = Annotated[SeasonMember, Depends(pool_member)]


def league_admin(member: InLeague) -> LeagueMember:
    _admins_only(member.coach, member.league_id)
    return member


def season_admin(member: InSeason) -> SeasonMember:
    _admins_only(member.coach, member.league_id)
    return member


def pool_admin(member: InPool) -> SeasonMember:
    _admins_only(member.coach, member.league_id)
    return member


def slot_admin(slot_id: int, coach: CurrentCoach, store: Store) -> SlotInfo:
    """The Coach Slot in the path, for an Admin of its League."""
    slot = store.slot(slot_id)
    _slot_in(coach, slot.league_id, Refused("unknown-slot", "No such coach slot."))
    _admins_only(coach, slot.league_id)
    return slot


LeagueAdmin = Annotated[LeagueMember, Depends(league_admin)]
SeasonAdmin = Annotated[SeasonMember, Depends(season_admin)]
PoolAdmin = Annotated[SeasonMember, Depends(pool_admin)]
AdminOfSlot = Annotated[SlotInfo, Depends(slot_admin)]
