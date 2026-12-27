"""HTTP routes for Battles: the Battle Server's checks and reports (M3), replays and stats (M6).
The Live Calc and Win Bar have none: the browser works them out.

The Battle Server, with its key:
- `POST /battle-server/team-check`      may this Coach bring this Team, and who on it may Tera
- `GET  /battle-server/match`           the Match these two names are about to play
- `POST /battle-server/battles`         a finished Battle: it decides their Match
- `POST /battle-server/practice-battles`  a finished practice Battle: kept in memory, never saved

A signed-in Coach:
- `POST /me/practice-stats`             their last practice Battle's stats, handed over once

Any Coach in the League:
- `GET  /leagues/{id}/battles/{battle}/stats`   what each Pokémon did, with its Set
- `GET  /seasons/{id}/pokemon-stats`            Season totals, unranked
- `GET  /seasons/{id}/defense-boosts`           moves like Iron Defense, for the site to judge
- `GET  /leagues/{id}/battles/{battle}`         its logs, to watch it again
- `GET  /leagues/{id}/battles`                  every replay, to search (501 so far)

The two Coaches in a Match, or an Admin:
- `POST /seasons/{id}/matches/{match}/replay`   a replay from main Showdown decides the Match
"""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager
from datetime import datetime
from functools import lru_cache
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field

from wcd_api.access.routes import CurrentCoach, get_engine, require_battle_server
from wcd_api.battles.practice import PracticeResults
from wcd_api.battles.replays import ReplayError, ReplaySite
from wcd_api.battles.rosters import TeamMember
from wcd_api.battles.store import BattleError, BattleStore, Report
from wcd_api.membership import InLeague, InSeason
from wcd_api.not_built import NotBuiltYet
from wcd_api.replays.timeline import Side
from wcd_api.season.format import shipped_format
from wcd_api.season.routes import get_seasons

router = APIRouter()

LONGEST_LOG = 5_000_000


@lru_cache(maxsize=1)
def get_battles() -> BattleStore:
    return BattleStore(get_engine(), get_seasons(), shipped_format())


@lru_cache(maxsize=1)
def get_replay_site() -> ReplaySite:
    return ReplaySite()


@lru_cache(maxsize=1)
def get_practices() -> PracticeResults:
    return PracticeResults(get_engine())


Practices = Annotated[PracticeResults, Depends(get_practices)]
Battles = Annotated[BattleStore, Depends(get_battles)]
Replays = Annotated[ReplaySite, Depends(get_replay_site)]


@contextmanager
def refusing() -> Iterator[None]:
    """Turn a refused step into an answer the site or the Battle Server can show."""
    try:
        yield
    except (BattleError, ReplayError) as err:
        status = 404 if err.code.startswith("unknown-") else 409
        if err.code == "showdown-unavailable":
            status = 502
        raise HTTPException(status, {"code": err.code, "message": str(err)}) from None


Name = Annotated[str, Field(max_length=64)]


class Member(BaseModel):
    species: Name
    ability: Name = ""
    item: Name = ""
    moves: list[Name] = Field(default=[], max_length=24)


class PokemonSet(Member):
    """A Set, as the simulator had it."""

    model_config = ConfigDict(extra="ignore")

    nature: Name = ""
    evs: dict[str, int] = {}
    ivs: dict[str, int] = {}
    level: int = 100
    tera_type: Name | None = None  # only a Tera Captain has one


class TeamCheckBody(BaseModel):
    name: str = Field(max_length=18)  # a Showdown username
    team: list[Member] = Field(max_length=24)


class TeamCheckOut(BaseModel):
    problems: list[str]  # none: the Team may play
    may_tera: list[int]  # places in the Team, from 0


class NextMatch(BaseModel):
    match_id: int
    week_number: int


class Teams(BaseModel):
    p1: list[PokemonSet] = Field(max_length=24)
    p2: list[PokemonSet] = Field(max_length=24)


class BattleReport(BaseModel):
    room_id: str = Field(min_length=1, max_length=60)
    format_id: str = Field(max_length=64)
    p1: str = Field(max_length=18)  # Showdown usernames, matched to Coach Slots and not kept
    p2: str = Field(max_length=18)
    teams: Teams
    started_at: AwareDatetime
    ended_at: AwareDatetime
    spectator_view: str = Field(max_length=LONGEST_LOG)
    full_log: str = Field(max_length=LONGEST_LOG)
    input_log: str = Field(max_length=LONGEST_LOG)


class BattleSaved(BaseModel):
    battle_id: int


class PracticeBattle(BaseModel):
    p1: str = Field(max_length=18)  # Showdown usernames
    p2: str = Field(max_length=18)
    spectator_view: str = Field(max_length=LONGEST_LOG)


class PracticeKept(BaseModel):
    saved: Literal[False] = False


class PracticePokemon(BaseModel):
    side: Side
    species: str  # as Showdown names it; practice needn't use a Roster
    kos: int
    indirect_kos: int
    fainted: bool
    damage_dealt: int  # % of max HP
    damage_taken: int
    switches_in: int


class PracticeStats(BaseModel):
    names: dict[Side, str]
    you: Side
    winner: Side | None  # none: a tie
    margin: int  # the winner's Pokémon left, counted as for a Match
    pokemon: list[PracticePokemon]


class BattleSummary(BaseModel):
    id: int
    source: Literal["battle-server", "showdown-replay"]
    match_id: int | None
    p1_slot_id: int | None
    p2_slot_id: int | None
    started_at: datetime
    ended_at: datetime | None


class BattleOut(BattleSummary):
    spectator_view: str
    full_log: str | None  # only once the Match is over
    am_playing: bool  # the site hides the Live Calc and Win Bar while this Battle is live


class ReplayBody(BaseModel):
    # An id, not a link, so nobody can make the server fetch some other address.
    replay_id: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)+$", max_length=100)


class BattlePokemon(BaseModel):
    slot_id: int | None
    species_id: str
    kos: int
    indirect_kos: int  # poison, hazards and so on; not in `kos`
    fainted: bool
    damage_dealt: int  # % of max HP
    damage_taken: int
    switches_in: int
    absorbed: int
    healed: int
    statuses: int
    status_damage: int
    hazard_damage: int
    turns_lost: int
    revealed: dict[str, int]  # "move: Knock Off" -> the turn it was first shown
    set: PokemonSet | None  # none for a replay


class BattleStats(BaseModel):
    id: int
    match_id: int | None
    p1_slot_id: int | None
    p2_slot_id: int | None
    played_at: datetime
    replay_id: str | None  # on the main Showdown site
    pokemon: list[BattlePokemon]


class PokemonStatsOut(BaseModel):
    slot_id: int | None
    species_id: str
    battles: int
    kos: int
    indirect_kos: int
    faints: int
    damage_dealt: int
    damage_taken: int
    switches_in: int
    absorbed: int
    healed: int
    statuses: int
    status_damage: int
    hazard_damage: int
    turns_lost: int


class PokemonCondition(BaseModel):
    hp: float  # from 0 to 1
    boosts: dict[str, int]
    status: str | None
    tera: str | None
    item_gone: bool


class DefenseBoostOut(BaseModel):
    battle_id: int
    slot_id: int | None
    species_id: str
    turn: int
    move: str
    user: PokemonCondition  # before the move
    foe: PokemonCondition
    user_set: PokemonSet
    foe_set: PokemonSet


@router.post("/battle-server/team-check", dependencies=[Depends(require_battle_server)])
def check_team(body: TeamCheckBody, store: Battles) -> TeamCheckOut:
    team = [TeamMember(**p.model_dump()) for p in body.team]
    return TeamCheckOut.model_validate(store.check_team(body.name, team), from_attributes=True)


@router.get("/battle-server/match", dependencies=[Depends(require_battle_server)])
def next_match(p1: str, p2: str, store: Battles) -> NextMatch:
    with refusing():
        return NextMatch.model_validate(
            store.find_match({"p1": p1, "p2": p2}), from_attributes=True
        )


@router.post(
    "/battle-server/battles", status_code=201, dependencies=[Depends(require_battle_server)]
)
def report_battle(body: BattleReport, store: Battles) -> BattleSaved:
    """Refused with "not-a-match" if these two have no Match left to play: nothing is saved."""
    teams: dict[Any, list[dict[str, Any]]] = body.teams.model_dump()
    report = Report(
        names={"p1": body.p1, "p2": body.p2},
        teams=teams,
        **body.model_dump(exclude={"p1", "p2", "teams"}),
    )
    with refusing():
        return BattleSaved(battle_id=store.record(report))


@router.post("/battle-server/practice-battles", dependencies=[Depends(require_battle_server)])
def report_practice(body: PracticeBattle, results: Practices) -> PracticeKept:
    """Read the same way as a Match, but never saved: see `battles/practice.py`."""
    with refusing():
        try:
            results.add({"p1": body.p1, "p2": body.p2}, body.spectator_view)
        except ValueError:
            raise BattleError("not-a-battle", "That isn't a finished 1v1 battle.") from None
    return PracticeKept()


@router.post("/me/practice-stats")
def take_practice_stats(coach: CurrentCoach, results: Practices) -> PracticeStats | None:
    """The Coach's newest practice Battle, handed over once. A POST, because it's gone after."""
    result = results.take(coach.id)
    if result is None:
        return None
    battle = result.battle
    return PracticeStats(
        names=result.names,
        you=result.you,
        winner=battle.winner,
        margin=battle.margin if battle.winner else 0,
        pokemon=[PracticePokemon.model_validate(p, from_attributes=True) for p in battle.pokemon],
    )


@router.post("/seasons/{season_id}/matches/{match_id}/replay", status_code=201)
def attach_replay(
    season_id: int,
    match_id: int,
    body: ReplayBody,
    member: InSeason,
    store: Battles,
    replays: Replays,
) -> BattleSaved:
    """The replay's result becomes the Match's. Only an Admin may replace a result."""
    season, slot, admin = member.season, member.slot_id, member.is_admin
    with refusing():
        store.check_may_attach(season, match_id, slot, is_admin=admin)  # before asking Showdown
        replay = replays.fetch(body.replay_id)
        battle_id = store.attach_replay(season, match_id, slot, replay=replay, is_admin=admin)
        return BattleSaved(battle_id=battle_id)


@router.get("/leagues/{league_id}/battles")
def list_battles(league_id: int, member: InLeague) -> list[BattleSummary]:
    raise NotBuiltYet("Replays", "M6")


@router.get("/leagues/{league_id}/battles/{battle_id}")
def battle(league_id: int, battle_id: int, member: InLeague, store: Battles) -> BattleOut:
    """Players are "p1" and "p2" in the logs; the site puts the Coaches' names back."""
    with refusing():
        b = store.battle(league_id, battle_id)
    logs = store.logs(battle_id)
    live = b.ended_at is None
    return BattleOut(
        id=b.id,
        source=b.source,
        match_id=b.match_id,
        p1_slot_id=b.p1_slot_id,
        p2_slot_id=b.p2_slot_id,
        started_at=b.started_at,
        ended_at=b.ended_at,
        spectator_view=logs.spectator_view,
        full_log=None if live else logs.full_log,
        am_playing=live and member.slot_id in (b.p1_slot_id, b.p2_slot_id),
    )


@router.get("/leagues/{league_id}/battles/{battle_id}/stats")
def stats_for_battle(
    league_id: int, battle_id: int, member: InLeague, store: Battles
) -> BattleStats:
    """Battles are only saved once they're over, so both Coaches' Sets are open to the League."""
    with refusing():
        b = store.battle(league_id, battle_id)
    return BattleStats(
        id=b.id,
        match_id=b.match_id,
        p1_slot_id=b.p1_slot_id,
        p2_slot_id=b.p2_slot_id,
        played_at=b.started_at,
        replay_id=b.source_id if b.source == "showdown-replay" else None,
        pokemon=[BattlePokemon.model_validate(p, from_attributes=True) for p in b.pokemon],
    )


@router.get("/seasons/{season_id}/pokemon-stats")
def stats_for_season(season_id: int, member: InSeason, store: Battles) -> list[PokemonStatsOut]:
    return [
        PokemonStatsOut.model_validate(t, from_attributes=True)
        for t in store.season_totals(season_id)
    ]


@router.get("/seasons/{season_id}/defense-boosts")
def defense_boosts(season_id: int, member: InSeason, store: Battles) -> list[DefenseBoostOut]:
    """Each time a move raised its user's defenses. The site runs the 1v1s: it has the damage
    calculator."""
    return [
        DefenseBoostOut.model_validate(b, from_attributes=True)
        for b in store.defense_boosts(season_id)
    ]
