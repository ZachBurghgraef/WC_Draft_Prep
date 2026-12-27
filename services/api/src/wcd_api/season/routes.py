"""HTTP routes for Seasons and Drafts. The web app's server calls these; browsers never do.

Any Coach in the League:
- `GET  /leagues/{id}/season`          the current Season, or null
- `GET  /leagues/{id}/seasons`         the names of all its Seasons, newest first
- `GET  /seasons/{id}`                any one of them
- `GET  /seasons/{id}/tier-list`       every Pokémon and its Point Value
- `GET  /pools/{id}/draft?after=V`     the draft room. With `after`, waits until something has
  changed since version V, or for a while, so the page can keep asking without hammering us
- `POST /pools/{id}/draft/picks`       a Pick, for the Coach whose turn it is
- `PUT  /pools/{id}/tera-captains`     the signed-in Coach's own, after the Draft
- `POST /pools/{id}/trades`           a Free Agent Trade, for the signed-in Coach
- `GET  /seasons/{id}/trades`         everyone's, newest first
- `PUT/DELETE /seasons/{id}/sign-up`  ask to play in the Season, or take it back
- `GET/POST /seasons/{id}/boards`, `PUT/DELETE /seasons/{id}/boards/{board}`   private boards

Admins only:
- `POST /admin/leagues/{id}/seasons`, `PUT /admin/seasons/{id}`
- `PUT  /admin/seasons/{id}/tier-list/{species}`, `POST /admin/seasons/{id}/tier-list/import`,
  `POST /admin/seasons/{id}/tier-list/reset`
- `POST /admin/seasons/{id}/pools`, `PUT/DELETE /admin/pools/{id}`,
  `PUT /admin/pools/{id}/order`, `POST /admin/pools/{id}/shuffle`
- `DELETE /admin/seasons/{id}/sign-ups/{slot}`   decline; putting the Coach in a Pool accepts
- `POST /admin/pools/{id}/draft/{start|pause|resume|undo|finish}`
"""

from __future__ import annotations

import asyncio
import time
from collections.abc import Iterator
from contextlib import contextmanager
from datetime import date, datetime
from functools import lru_cache
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field

from wcd_api.access.routes import CurrentCoach, get_engine, require_admin
from wcd_api.access.store import Coach
from wcd_api.season.draft import DraftError
from wcd_api.season.format import shipped_format
from wcd_api.season.rosters import Held
from wcd_api.season.store import (
    Board,
    DraftRoom,
    Pool,
    Price,
    Season,
    SeasonError,
    SeasonSettings,
    SeasonStore,
    slot_in_league,
)

LONGEST_WAIT_SECONDS = 25
CHECK_SECONDS = 0.5

router = APIRouter()


@lru_cache(maxsize=1)
def get_seasons() -> SeasonStore:
    return SeasonStore(get_engine(), shipped_format())


Seasons = Annotated[SeasonStore, Depends(get_seasons)]


@contextmanager
def refusing() -> Iterator[None]:
    """Turn a refused step into an answer the site can show."""
    try:
        yield
    except (SeasonError, DraftError) as err:
        status = 404 if err.code.startswith("unknown-") else 409
        raise HTTPException(status, {"code": err.code, "message": str(err)}) from None


def _member(coach: Coach, league_id: int) -> int:
    """The Coach's slot in this League. Other Leagues' Seasons look like they don't exist."""
    slot = slot_in_league(coach, league_id)
    if slot is None:
        raise HTTPException(404, {"code": "unknown-season", "message": "No such season."})
    return slot


def _season_for(coach: Coach, season_id: int, store: SeasonStore) -> tuple[Season, int]:
    with refusing():
        season = store.season(season_id)
    return season, _member(coach, season.league_id)


def _pool_for(coach: Coach, pool_id: int, store: SeasonStore) -> tuple[Season, int]:
    with refusing():
        season = store.season(store.pool(pool_id).season_id)
    return season, _member(coach, season.league_id)


def admin_season(season_id: int, coach: CurrentCoach, store: Seasons) -> int:
    season, _ = _season_for(coach, season_id, store)
    require_admin(coach, season.league_id)
    return season_id


def admin_pool(pool_id: int, coach: CurrentCoach, store: Seasons) -> int:
    season, _ = _pool_for(coach, pool_id, store)
    require_admin(coach, season.league_id)
    return pool_id


AdminSeason = Annotated[int, Depends(admin_season)]
AdminPool = Annotated[int, Depends(admin_pool)]


# --- Models ---------------------------------------------------------------------------------


class SettingsBody(BaseModel):
    roster_size: int = Field(ge=1, le=20)
    point_budget: int = Field(ge=1, le=999)
    pick_timer_seconds: int = Field(ge=10, le=24 * 60 * 60)
    tera_captains: int = Field(ge=0, le=20)
    tera_budget: int = Field(ge=0, le=999)
    battle_bans: list[Annotated[str, Field(min_length=1, max_length=40)]] = Field(max_length=100)
    free_agent_trades: int = Field(ge=0, le=99)
    last_trade_day: date | None
    deadline_day: int = Field(ge=0, le=6)  # 0 is the day the week starts
    deadline_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    deadline_zone: str = Field(min_length=1, max_length=64)

    @classmethod
    def of(cls, s: SeasonSettings) -> SettingsBody:
        return cls.model_validate(s, from_attributes=True)


class PoolSlotOut(BaseModel):
    slot_id: int
    label: str
    coach_name: str | None


class PoolOut(BaseModel):
    id: int
    name: str
    draft_at: datetime | None
    draft_status: str
    order: list[PoolSlotOut]

    @classmethod
    def of(cls, p: Pool) -> PoolOut:
        return cls.model_validate(p, from_attributes=True)


class SeasonOut(BaseModel):
    id: int
    league_id: int
    name: str
    format_id: str
    format_name: str
    settings: SettingsBody
    tier_list_source: str
    drafting_started: bool
    rules_fixed: bool  # while its Drafts are running
    pools: list[PoolOut]
    sign_ups: list[PoolSlotOut]  # everyone's for an Admin, otherwise only your own
    my_slot_id: int
    my_pool_id: int | None

    @classmethod
    def of(cls, s: Season, coach: Coach, slot_id: int) -> SeasonOut:
        sees_all = coach.is_admin_of(s.league_id)
        mine = (p.id for p in s.pools if slot_id in {m.slot_id for m in p.order})
        return cls(
            id=s.id,
            league_id=s.league_id,
            name=s.name,
            format_id=s.format_id,
            format_name=s.format_name,
            settings=SettingsBody.of(s.settings),
            tier_list_source=s.tier_list_source,
            drafting_started=s.drafting_started,
            rules_fixed=s.rules_fixed,
            pools=[PoolOut.of(p) for p in s.pools],
            sign_ups=[
                PoolSlotOut.model_validate(c, from_attributes=True)
                for c in s.sign_ups
                if sees_all or c.slot_id == slot_id
            ],
            my_slot_id=slot_id,
            my_pool_id=next(mine, None),
        )


class SeasonName(BaseModel):
    id: int
    name: str


class TierEntryOut(BaseModel):
    species_id: str
    name: str
    points: int | None
    tera_points: int | None
    banned: bool


class NewSeason(BaseModel):
    name: str = Field(min_length=1, max_length=100)


class SeasonUpdate(NewSeason):
    settings: SettingsBody


class TierEntryBody(BaseModel):
    points: int | None = Field(ge=0, le=999)
    tera_points: int | None = Field(ge=0, le=999)
    banned: bool


class TierListImport(BaseModel):
    text: str = Field(max_length=100_000)
    source: str = Field(default="", max_length=200)


class NewPool(BaseModel):
    name: str = Field(min_length=1, max_length=64)


class PoolUpdate(NewPool):
    draft_at: AwareDatetime | None


class PoolOrder(BaseModel):
    slot_ids: list[int] = Field(max_length=100)


class PickBody(BaseModel):
    species_id: str = Field(max_length=64)
    tera_captain: bool = False


class TradeBody(BaseModel):
    drop: str = Field(max_length=64)
    add: str = Field(max_length=64)


class CaptainsBody(BaseModel):
    species_ids: list[str] = Field(max_length=20)


class BoardBody(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    species: list[str] = Field(max_length=40)
    tera_captains: list[str] = Field(default=[], max_length=40)  # some of `species`


class BoardOut(BaseModel):
    id: int
    name: str
    species: list[str]
    tera_captains: list[str]

    @classmethod
    def of(cls, b: Board) -> BoardOut:
        return cls(id=b.id, name=b.name, species=b.species, tera_captains=b.tera_captains)


class RosterPick(BaseModel):
    species_id: str
    points: int
    round: int
    catch_up: bool


class RosterMon(BaseModel):
    species_id: str
    points: int


class DraftCoach(BaseModel):
    slot_id: int
    name: str
    points_left: int  # after every trade, with Tera Captains at their captain price
    most_for_next_pick: int
    owed: int
    roster: list[RosterPick]  # as drafted
    current: list[RosterMon]  # this week, with the Free Agent Trades that have started
    tera_captains: list[str]  # this week
    upcoming: list[RosterMon]  # with every trade made. Trades and captains are chosen from these
    upcoming_captains: list[str]
    problems: list[str]  # why a finished Roster doesn't fit the Season's rules as they are now


class TradeOut(BaseModel):
    slot_id: int
    coach_name: str
    dropped: str
    added: str
    at: datetime
    starts_at: datetime  # the next week if it was made after a Weekly Deadline


class TradesOut(BaseModel):
    open: bool
    trades: list[TradeOut]


class TurnOut(BaseModel):
    slot_id: int
    round: int
    picks_left: int


class RoomOut(BaseModel):
    pool_id: int
    pool_name: str
    draft_at: datetime | None
    status: Literal["waiting", "live", "paused", "done"]
    version: int
    seconds_left: int | None
    pause_reason: str | None
    can_finish: bool
    turn: TurnOut | None
    up_next: list[int]
    coaches: list[DraftCoach]  # in draft order
    last_was_skip: bool
    my_slot_id: int
    am_admin: bool

    @classmethod
    def of(cls, room: DraftRoom, coach: Coach, slot_id: int) -> RoomOut:
        draft = room.draft
        budget = room.season.settings.point_budget
        drafted: dict[int, list[RosterPick]] = {}
        for p in draft.log if draft else []:
            drafted.setdefault(p.pick.slot_id, []).append(
                RosterPick(
                    species_id=p.pick.species_id,
                    points=p.pick.points,
                    round=p.round,
                    catch_up=p.catch_up,
                )
            )
        turn = draft.turn if draft and room.status != "done" else None
        return cls(
            pool_id=room.pool.id,
            pool_name=room.pool.name,
            draft_at=room.pool.draft_at,
            status=room.status,  # type: ignore[arg-type]  # pydantic checks it
            version=room.version,
            seconds_left=room.seconds_left,
            pause_reason=room.pause_reason,
            can_finish=turn is not None and draft is not None and draft.in_catch_up_rounds,
            turn=(
                TurnOut(slot_id=turn.slot_id, round=turn.round, picks_left=turn.picks_left)
                if turn
                else None
            ),
            up_next=draft.upcoming(5) if draft and turn else [],
            coaches=[
                DraftCoach(
                    slot_id=s.slot_id,
                    name=s.coach_name or s.label,
                    points_left=theirs.points_left if theirs else budget,
                    most_for_next_pick=draft.most_for_next_pick(s.slot_id) if draft else budget,
                    owed=draft.owed(s.slot_id) if draft else 0,
                    roster=drafted.get(s.slot_id, []),
                    current=_mons(theirs.now) if theirs else [],
                    tera_captains=list(theirs.now.tera_captains) if theirs else [],
                    upcoming=_mons(theirs.upcoming) if theirs else [],
                    upcoming_captains=list(theirs.upcoming.tera_captains) if theirs else [],
                    problems=list(theirs.problems) if theirs else [],
                )
                for s in room.pool.order
                for theirs in [room.rosters.get(s.slot_id)]
            ],
            last_was_skip=bool(
                draft and draft.events and (not draft.log or draft.events[-1] != draft.log[-1].pick)
            ),
            my_slot_id=slot_id,
            am_admin=coach.is_admin_of(room.season.league_id),
        )


def _mons(held: Held) -> list[RosterMon]:
    return [RosterMon(species_id=p.species_id, points=p.points) for p in held.pokemon]


# --- Seasons, for every Coach ----------------------------------------------------------------


@router.get("/leagues/{league_id}/season")
def current_season(league_id: int, coach: CurrentCoach, store: Seasons) -> SeasonOut | None:
    slot = _member(coach, league_id)
    season = store.current_season(league_id)
    return SeasonOut.of(season, coach, slot) if season else None


@router.get("/leagues/{league_id}/seasons")
def list_seasons(league_id: int, coach: CurrentCoach, store: Seasons) -> list[SeasonName]:
    _member(coach, league_id)
    return [SeasonName(id=i, name=name) for i, name in store.season_names(league_id)]


@router.get("/seasons/{season_id}")
def one_season(season_id: int, coach: CurrentCoach, store: Seasons) -> SeasonOut:
    season, slot = _season_for(coach, season_id, store)
    return SeasonOut.of(season, coach, slot)


@router.get("/seasons/{season_id}/tier-list")
def tier_list(season_id: int, coach: CurrentCoach, store: Seasons) -> list[TierEntryOut]:
    _season_for(coach, season_id, store)
    return [
        TierEntryOut.model_validate(e, from_attributes=True) for e in store.tier_list(season_id)
    ]


@router.put("/seasons/{season_id}/sign-up", status_code=204)
def sign_up(season_id: int, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _season_for(coach, season_id, store)
    with refusing():
        store.sign_up(season_id, slot)


@router.delete("/seasons/{season_id}/sign-up", status_code=204)
def withdraw_sign_up(season_id: int, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _season_for(coach, season_id, store)
    store.drop_sign_up(season_id, slot)


# --- The draft room --------------------------------------------------------------------------


@router.get("/pools/{pool_id}/draft")
async def draft_room(
    pool_id: int, coach: CurrentCoach, store: Seasons, after: int | None = None
) -> RoomOut:
    _, slot = await asyncio.to_thread(_pool_for, coach, pool_id, store)
    if after is not None:
        give_up = time.monotonic() + LONGEST_WAIT_SECONDS
        # The timers move on their own (main.run_pick_timers), so watching the version is enough.
        while await asyncio.to_thread(store.version, pool_id) == after:
            if time.monotonic() >= give_up:
                break
            await asyncio.sleep(CHECK_SECONDS)
    with refusing():
        room = await asyncio.to_thread(store.room, pool_id)
    return RoomOut.of(room, coach, slot)


@router.post("/pools/{pool_id}/draft/picks", status_code=204)
def make_pick(pool_id: int, body: PickBody, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _pool_for(coach, pool_id, store)
    with refusing():
        store.pick(pool_id, slot, body.species_id, captain=body.tera_captain)


@router.put("/pools/{pool_id}/tera-captains", status_code=204)
def name_captains(pool_id: int, body: CaptainsBody, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _pool_for(coach, pool_id, store)
    with refusing():
        store.name_tera_captains(pool_id, slot, body.species_ids)


# --- Free Agent Trades -----------------------------------------------------------------------


@router.post("/pools/{pool_id}/trades", status_code=204)
def make_trade(pool_id: int, body: TradeBody, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _pool_for(coach, pool_id, store)
    with refusing():
        store.trade(pool_id, slot, body.drop, body.add)


@router.get("/seasons/{season_id}/trades")
def list_trades(season_id: int, coach: CurrentCoach, store: Seasons) -> TradesOut:
    season, _ = _season_for(coach, season_id, store)
    return TradesOut(
        open=store.trading_open(season),
        trades=[
            TradeOut(
                slot_id=t.trade.slot_id,
                coach_name=t.coach_name,
                dropped=t.trade.dropped,
                added=t.trade.added,
                at=t.at,
                starts_at=t.starts_at,
            )
            for t in store.trades(season)
        ],
    )


# --- Planner boards: always the signed-in Coach's own ----------------------------------------


@router.get("/seasons/{season_id}/boards")
def list_boards(season_id: int, coach: CurrentCoach, store: Seasons) -> list[BoardOut]:
    _, slot = _season_for(coach, season_id, store)
    return [BoardOut.of(b) for b in store.boards(season_id, slot)]


@router.post("/seasons/{season_id}/boards", status_code=201)
def create_board(season_id: int, body: BoardBody, coach: CurrentCoach, store: Seasons) -> BoardOut:
    _, slot = _season_for(coach, season_id, store)
    with refusing():
        board = store.save_board(season_id, slot, body.name, body.species, body.tera_captains)
    return BoardOut.of(board)


@router.put("/seasons/{season_id}/boards/{board_id}")
def update_board(
    season_id: int, board_id: int, body: BoardBody, coach: CurrentCoach, store: Seasons
) -> BoardOut:
    _, slot = _season_for(coach, season_id, store)
    with refusing():
        board = store.save_board(
            season_id, slot, body.name, body.species, body.tera_captains, board_id
        )
    return BoardOut.of(board)


@router.delete("/seasons/{season_id}/boards/{board_id}", status_code=204)
def delete_board(season_id: int, board_id: int, coach: CurrentCoach, store: Seasons) -> None:
    _, slot = _season_for(coach, season_id, store)
    store.delete_board(season_id, slot, board_id)


# --- Admin: setup ----------------------------------------------------------------------------


@router.post("/admin/leagues/{league_id}/seasons", status_code=201)
def create_season(
    league_id: int, body: NewSeason, coach: CurrentCoach, store: Seasons
) -> SeasonOut:
    require_admin(coach, league_id)
    slot = _member(coach, league_id)
    return SeasonOut.of(store.create_season(league_id, body.name), coach, slot)


@router.put("/admin/seasons/{season_id}", status_code=204)
def update_season(season_id: AdminSeason, body: SeasonUpdate, store: Seasons) -> None:
    with refusing():
        store.update_settings(season_id, body.name, SeasonSettings(**body.settings.model_dump()))


@router.put("/admin/seasons/{season_id}/tier-list/{species_id}", status_code=204)
def set_tier_entry(
    season_id: AdminSeason, species_id: str, body: TierEntryBody, store: Seasons
) -> None:
    with refusing():
        store.set_tier_entry(
            season_id, species_id, Price(body.points, body.tera_points, body.banned)
        )


@router.post("/admin/seasons/{season_id}/tier-list/import")
def import_tier_list(
    season_id: AdminSeason, body: TierListImport, store: Seasons
) -> dict[str, list[str]]:
    """`problems` lists the lines that couldn't be read; if there are any, nothing was changed."""
    with refusing():
        return {"problems": store.import_tier_list(season_id, body.text, body.source)}


@router.post("/admin/seasons/{season_id}/tier-list/reset", status_code=204)
def reset_tier_list(season_id: AdminSeason, store: Seasons) -> None:
    with refusing():
        store.reset_tier_list(season_id)


@router.post("/admin/seasons/{season_id}/pools", status_code=201)
def add_pool(season_id: AdminSeason, body: NewPool, store: Seasons) -> PoolOut:
    return PoolOut.of(store.add_pool(season_id, body.name))


@router.put("/admin/pools/{pool_id}")
def update_pool(pool_id: AdminPool, body: PoolUpdate, store: Seasons) -> PoolOut:
    return PoolOut.of(store.update_pool(pool_id, body.name, body.draft_at))


@router.delete("/admin/pools/{pool_id}", status_code=204)
def remove_pool(pool_id: AdminPool, store: Seasons) -> None:
    with refusing():
        store.remove_pool(pool_id)


@router.put("/admin/pools/{pool_id}/order")
def set_order(pool_id: AdminPool, body: PoolOrder, store: Seasons) -> PoolOut:
    with refusing():
        return PoolOut.of(store.set_order(pool_id, body.slot_ids))


@router.post("/admin/pools/{pool_id}/shuffle")
def shuffle_order(pool_id: AdminPool, store: Seasons) -> PoolOut:
    with refusing():
        return PoolOut.of(store.shuffle_order(pool_id))


@router.delete("/admin/seasons/{season_id}/sign-ups/{slot_id}", status_code=204)
def decline_sign_up(season_id: AdminSeason, slot_id: int, store: Seasons) -> None:
    store.drop_sign_up(season_id, slot_id)


# --- Admin: running a Draft ------------------------------------------------------------------


@router.post("/admin/pools/{pool_id}/draft/{step}", status_code=204)
def run_draft(
    pool_id: AdminPool,
    step: Literal["start", "pause", "resume", "undo", "finish"],
    store: Seasons,
) -> None:
    steps = {
        "start": store.start_draft,
        "pause": store.pause_draft,
        "resume": store.resume_draft,
        "undo": store.undo,
        "finish": store.finish_draft,
    }
    with refusing():
        steps[step](pool_id)
