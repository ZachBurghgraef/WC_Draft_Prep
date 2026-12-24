"""HTTP routes for Battles: the Battle Server's reports (M3), replays and stats (M6), the Win Bar
(M9). Skeleton: every one answers 501.

The Battle Server, with its key:
- `GET  /battle-server/roster/{name}`   the Roster its Team check allows, by Showdown username
- `POST /battle-server/battles`         a finished Battle: its logs and result

Any Coach in the League:
- `GET  /leagues/{id}/battles`                  live ones first, then replays
- `POST /leagues/{id}/battles/import`           a replay from main Showdown
- `GET  /leagues/{id}/battles/{battle}`         the Spectator View; the Full Log once it's over
- `GET  /leagues/{id}/battles/{battle}/stats`   per Pokémon, once it's over
- `GET  /leagues/{id}/battles/{battle}/win-bar` refused to its two players while it's live
- `GET  /seasons/{id}/pokemon-stats`            Season totals, unranked: what an MVP race will use
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import AwareDatetime, BaseModel, Field

from wcd_api.access.routes import require_battle_server
from wcd_api.membership import InLeague, InSeason
from wcd_api.not_built import NotBuiltYet

router = APIRouter()

LONGEST_LOG = 5_000_000


class BattleRoster(BaseModel):
    season_id: int
    format_id: str
    species_ids: list[str]  # after Free Agent Trades
    tera_captains: list[str]
    battle_bans: list[str]


class BattleReport(BaseModel):
    room_id: str = Field(min_length=1, max_length=100)
    format_id: str = Field(max_length=64)
    p1: str = Field(max_length=18)  # Showdown usernames, matched to Coach Slots and not kept
    p2: str = Field(max_length=18)
    winner: Literal["p1", "p2"]  # the format has no ties
    p1_left: int = Field(ge=0, le=6)
    p2_left: int = Field(ge=0, le=6)
    started_at: AwareDatetime
    ended_at: AwareDatetime
    spectator_view: str = Field(max_length=LONGEST_LOG)
    full_log: str = Field(max_length=LONGEST_LOG)
    input_log: str = Field(max_length=LONGEST_LOG)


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


class ReplayImport(BaseModel):
    # An id, not a link, so nobody can make the server fetch some other address.
    replay_id: str = Field(pattern=r"^[a-z0-9]+(-[a-z0-9]+)+$", max_length=100)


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


class WinBarOut(BaseModel):
    turn: int
    p1_win_chance: float


@router.get("/battle-server/roster/{name}", dependencies=[Depends(require_battle_server)])
def battle_roster(name: str) -> BattleRoster:
    raise NotBuiltYet("Roster checks", "M3")


@router.post(
    "/battle-server/battles", status_code=201, dependencies=[Depends(require_battle_server)]
)
def report_battle(body: BattleReport) -> BattleSummary:
    raise NotBuiltYet("Battle recording", "M3")


@router.get("/leagues/{league_id}/battles")
def list_battles(league_id: int, member: InLeague) -> list[BattleSummary]:
    raise NotBuiltYet("Replays", "M6")


@router.post("/leagues/{league_id}/battles/import", status_code=201)
def import_replay(league_id: int, body: ReplayImport, member: InLeague) -> BattleSummary:
    raise NotBuiltYet("Replay import", "M6")


@router.get("/leagues/{league_id}/battles/{battle_id}")
def battle(league_id: int, battle_id: int, member: InLeague) -> BattleOut:
    raise NotBuiltYet("Replays", "M6")


@router.get("/leagues/{league_id}/battles/{battle_id}/stats")
def stats_for_battle(league_id: int, battle_id: int, member: InLeague) -> list[PokemonStatsOut]:
    raise NotBuiltYet("Battle stats", "M6")


@router.get("/leagues/{league_id}/battles/{battle_id}/win-bar")
def win_bar(league_id: int, battle_id: int, member: InLeague) -> list[WinBarOut]:
    raise NotBuiltYet("The win bar", "M9")


@router.get("/seasons/{season_id}/pokemon-stats")
def stats_for_season(season_id: int, member: InSeason) -> list[PokemonStatsOut]:
    raise NotBuiltYet("Season stats", "M6")
