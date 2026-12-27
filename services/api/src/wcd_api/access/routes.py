"""HTTP routes for league access. The web app's server calls these; browsers never do, except to
open `/battle-pass/{ticket}`.

- `POST /auth/discord`        Discord code (+ optional invite) -> session token
- `POST /auth/sign-out`       end the session
- `GET  /me`                  the signed-in Coach
- `DELETE /me`                delete the signed-in Coach's account
- `POST /me/showdown-link`     start linking a Showdown name: returns a one-time code
- `POST /me/battle-ticket`    a one-time ticket for `/battle-pass/{ticket}`
- `GET  /battle-pass/{ticket}` the Coach's browser: lets its network reach the Battle Server, then
  sends it to the Showdown client (ADR 0011)
- `GET  /invites/{token}`     what an Invite Link page may show before sign-in
- `GET/POST /admin/leagues/{id}/slots`, `POST /admin/slots/{id}/invite`,
  `DELETE /admin/slots/{id}/invite`, `DELETE /admin/slots/{id}/coach`       Admins only
- `GET  /battle-server/admission/{name}`  the Battle Server's login filter (shared key)
- `POST /battle-server/showdown-link`     the Battle Server confirms a code typed by the name's
  owner (shared key)
- `GET  /battle-server/gate`  Caddy, before every Battle Server request: may this network in?
"""

from __future__ import annotations

import hmac
import os
from datetime import datetime
from functools import lru_cache
from typing import Annotated, Any

from fastapi import APIRouter, Depends, Header, HTTPException, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, Field
from sqlalchemy import Engine, create_engine

from wcd_api.access.discord import DiscordClient, DiscordSettings, HttpDiscordClient
from wcd_api.access.store import (
    AccessError,
    AccessStore,
    Coach,
    InviteStatus,
    SlotInfo,
    client_network,
)
from wcd_api.db import bring_up_to_date

DEFAULT_DATABASE_URL = "sqlite:///wcd.sqlite3"
DEFAULT_SITE_URL = "http://localhost:3000"
DEFAULT_SHOWDOWN_CLIENT_URL = "https://play.pokemonshowdown.com/~~localhost:8000"

router = APIRouter()


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    """The API's database, brought up to date before anything reads it."""
    engine = create_engine(os.environ.get("WCD_DATABASE_URL", DEFAULT_DATABASE_URL))
    bring_up_to_date(engine)
    return engine


@lru_cache(maxsize=1)
def get_store() -> AccessStore:
    id_key = os.environ.get("WCD_ID_KEY")
    if not id_key:
        raise RuntimeError("Set WCD_ID_KEY, the key that scrambles Discord IDs (deploy/README.md).")
    return AccessStore(get_engine(), id_key=id_key)


def get_discord() -> DiscordClient:
    settings = DiscordSettings.from_env()
    if settings is None:
        raise HTTPException(503, "Discord sign-in isn't configured on this server.")
    return HttpDiscordClient(settings)


def battle_server_key() -> str | None:
    return os.environ.get("WCD_BATTLE_SERVER_KEY") or None


Store = Annotated[AccessStore, Depends(get_store)]


def refuse(err: AccessError, status: int = 403) -> HTTPException:
    return HTTPException(status, {"code": err.code, "message": str(err)})


def _bearer(authorization: str | None) -> str | None:
    if authorization and authorization.lower().startswith("bearer "):
        return authorization[7:].strip() or None
    return None


def current_coach(store: Store, authorization: Annotated[str | None, Header()] = None) -> Coach:
    """Every route that isn't public depends on this: no valid session, no access."""
    token = _bearer(authorization)
    coach = store.coach_for_session(token) if token else None
    if coach is None:
        raise HTTPException(
            401,
            {"code": "signed-out", "message": "Sign in first."},
            headers={"WWW-Authenticate": "Bearer"},
        )
    return coach


CurrentCoach = Annotated[Coach, Depends(current_coach)]


def require_admin(coach: Coach, league_id: int) -> None:
    if not coach.is_admin_of(league_id):
        raise HTTPException(403, {"code": "admins-only", "message": "Only league admins can."})


# --- Models ---------------------------------------------------------------------------------


class SlotOut(BaseModel):
    id: int
    league_id: int
    league_name: str
    label: str
    is_admin: bool
    coach_name: str | None

    @classmethod
    def of(cls, s: SlotInfo) -> SlotOut:
        return cls(
            id=s.id,
            league_id=s.league_id,
            league_name=s.league_name,
            label=s.label,
            is_admin=s.is_admin,
            coach_name=s.coach_name,
        )


class PendingLinkOut(BaseModel):
    showdown_userid: str
    expires_at: datetime


class CoachOut(BaseModel):
    id: int
    display_name: str
    discord_username: str
    showdown_userid: str | None
    pending_showdown_link: PendingLinkOut | None
    slots: list[SlotOut]

    @classmethod
    def of(cls, c: Coach, store: AccessStore | None = None) -> CoachOut:
        pending = store.pending_showdown_link(c.id) if store else None
        return cls(
            id=c.id,
            display_name=c.display_name,
            discord_username=c.discord_username,
            showdown_userid=c.showdown_userid,
            pending_showdown_link=(
                PendingLinkOut(showdown_userid=pending[0], expires_at=pending[1])
                if pending
                else None
            ),
            slots=[SlotOut.of(s) for s in c.slots],
        )


class DiscordSignIn(BaseModel):
    code: str = Field(min_length=1, max_length=512)
    redirect_uri: str = Field(min_length=1, max_length=512)
    invite: str | None = Field(default=None, max_length=128)


class SessionOut(BaseModel):
    session_token: str
    coach: CoachOut
    claimed_slot: SlotOut | None


class ShowdownName(BaseModel):
    name: str = Field(max_length=64)


class LinkRequestOut(BaseModel):
    showdown_userid: str
    code: str
    expires_at: datetime


class LinkConfirm(BaseModel):
    name: str = Field(max_length=64)
    code: str = Field(max_length=32)


class NewSlot(BaseModel):
    label: str = Field(min_length=1, max_length=64)


class InviteOut(BaseModel):
    token: str
    slot_id: int
    expires_at: datetime


class InvitePreview(BaseModel):
    status: InviteStatus
    league_name: str
    slot_label: str
    expires_at: datetime


# --- Sign-in and sessions -------------------------------------------------------------------


@router.post("/auth/discord")
def sign_in_with_discord(
    body: DiscordSignIn,
    store: Store,
    discord: Annotated[DiscordClient, Depends(get_discord)],
) -> SessionOut:
    try:
        identity = discord.identify(body.code, body.redirect_uri)
        result = store.sign_in(identity, body.invite)
    except AccessError as err:
        raise refuse(err) from None
    return SessionOut(
        session_token=result.session_token,
        coach=CoachOut.of(result.coach),
        claimed_slot=SlotOut.of(result.claimed_slot) if result.claimed_slot else None,
    )


@router.post("/auth/sign-out", status_code=204)
def sign_out(store: Store, authorization: Annotated[str | None, Header()] = None) -> None:
    token = _bearer(authorization)
    if token:
        store.sign_out(token)


@router.get("/me")
def me(coach: CurrentCoach, store: Store) -> CoachOut:
    return CoachOut.of(coach, store)


@router.delete("/me", status_code=204)
def delete_me(coach: CurrentCoach, store: Store) -> None:
    try:
        store.delete_account(coach.id)
    except AccessError as err:
        raise refuse(err, 409) from None


@router.post("/me/showdown-link", status_code=201)
def request_showdown_link(body: ShowdownName, coach: CurrentCoach, store: Store) -> LinkRequestOut:
    """Nothing is linked yet: the code proves ownership once typed on the Battle Server."""
    try:
        req = store.request_showdown_link(coach.id, body.name)
    except AccessError as err:
        raise refuse(err, 422) from None
    return LinkRequestOut(
        showdown_userid=req.showdown_userid, code=req.code, expires_at=req.expires_at
    )


# --- Reaching the Battle Server (ADR 0011) --------------------------------------------------


def request_network(x_wcd_client_ip: Annotated[str | None, Header()] = None) -> str | None:
    """The caller's network. Caddy sets the header on every request, replacing any the caller
    sent. WCD_ALLOW_PRIVATE_CLIENTS is for local testing only, where every address is private."""
    allow_private = bool(os.environ.get("WCD_ALLOW_PRIVATE_CLIENTS"))
    return client_network(x_wcd_client_ip or "", allow_private=allow_private)


Network = Annotated[str | None, Depends(request_network)]


class BattleTicketOut(BaseModel):
    ticket: str


@router.post("/me/battle-ticket", status_code=201)
def create_battle_ticket(
    _: CurrentCoach, store: Store, authorization: Annotated[str | None, Header()] = None
) -> BattleTicketOut:
    try:
        return BattleTicketOut(ticket=store.create_battle_ticket(_bearer(authorization) or ""))
    except AccessError as err:
        raise refuse(err, 401) from None


@router.get("/battle-pass/{ticket}")
def open_battle_server(ticket: str, store: Store, network: Network) -> Response:
    """A bad ticket gets a 404, which Caddy turns into a dropped connection."""
    target = os.environ.get("WCD_SHOWDOWN_CLIENT_URL") or DEFAULT_SHOWDOWN_CLIENT_URL
    try:
        store.use_battle_ticket(ticket, network)
    except AccessError as err:
        if err.code != "hidden-address":
            raise refuse(err, 404) from None
        site = (os.environ.get("WCD_SITE_URL") or DEFAULT_SITE_URL).rstrip("/")
        target = f"{site}/battle?problem=hidden-address"
    return RedirectResponse(target, 303, headers={"Cache-Control": "no-store"})


@router.get("/battle-server/gate", status_code=204)
def battle_server_gate(store: Store, network: Network) -> None:
    """No key: Caddy asks this itself and never forwards `/battle-server/*` from outside."""
    if not store.may_reach_battle_server(network):
        raise HTTPException(403)


# --- Invite Links ---------------------------------------------------------------------------


@router.get("/invites/{token}")
def invite_preview(token: str, store: Store) -> InvitePreview:
    try:
        info = store.invite_info(token)
    except AccessError as err:
        raise refuse(err, 404) from None
    return InvitePreview(
        status=info.status,
        league_name=info.league_name,
        slot_label=info.slot_label,
        expires_at=info.expires_at,
    )


# --- Admin ----------------------------------------------------------------------------------


@router.get("/admin/leagues/{league_id}/slots")
def list_slots(league_id: int, coach: CurrentCoach, store: Store) -> list[SlotOut]:
    require_admin(coach, league_id)
    return [SlotOut.of(s) for s in store.slots_in(league_id)]


@router.post("/admin/leagues/{league_id}/slots", status_code=201)
def create_slot(league_id: int, body: NewSlot, coach: CurrentCoach, store: Store) -> SlotOut:
    require_admin(coach, league_id)
    return SlotOut.of(store.create_slot(league_id, body.label))


def _admin_slot(slot_id: int, coach: Coach, store: AccessStore) -> SlotInfo:
    try:
        slot = store.slot(slot_id)
    except AccessError as err:
        raise refuse(err, 404) from None
    require_admin(coach, slot.league_id)
    return slot


@router.post("/admin/slots/{slot_id}/invite", status_code=201)
def create_invite(slot_id: int, coach: CurrentCoach, store: Store) -> InviteOut:
    _admin_slot(slot_id, coach, store)
    try:
        invite = store.create_invite(slot_id)
    except AccessError as err:
        raise refuse(err, 409) from None
    return InviteOut(token=invite.token, slot_id=invite.slot_id, expires_at=invite.expires_at)


@router.delete("/admin/slots/{slot_id}/invite")
def revoke_invite(slot_id: int, coach: CurrentCoach, store: Store) -> dict[str, int]:
    _admin_slot(slot_id, coach, store)
    return {"revoked": store.revoke_invites(slot_id)}


@router.delete("/admin/slots/{slot_id}/coach", status_code=204)
def remove_coach(slot_id: int, coach: CurrentCoach, store: Store) -> None:
    """Deletes the account too, unless the Coach holds a slot in another League."""
    _admin_slot(slot_id, coach, store)
    try:
        store.remove_from_slot(slot_id)
    except AccessError as err:
        raise refuse(err, 409) from None


# --- Battle Server --------------------------------------------------------------------------


def require_battle_server(
    key: Annotated[str | None, Depends(battle_server_key)],
    x_wcd_battle_server_key: Annotated[str | None, Header()] = None,
) -> None:
    """Only the Battle Server, with the shared key, may call these. The key must be configured:
    with no key set, nothing is admitted."""
    if key is None or x_wcd_battle_server_key is None:
        raise HTTPException(401, "Battle Server key required.")
    if not hmac.compare_digest(key, x_wcd_battle_server_key):
        raise HTTPException(401, "Battle Server key required.")


@router.get("/battle-server/admission/{name}", dependencies=[Depends(require_battle_server)])
def battle_server_admission(name: str, store: Store) -> dict[str, Any]:
    """Roster login filter (ADR 0007, ADR 0010)."""
    status = store.admission(name)
    return {"admitted": status == "admitted", "pending": status == "pending"}


@router.post("/battle-server/showdown-link", dependencies=[Depends(require_battle_server)])
def battle_server_confirm_link(body: LinkConfirm, store: Store) -> dict[str, Any]:
    """The owner of a registered Showdown name typed `/leaguelink CODE` while logged in as it."""
    try:
        coach = store.confirm_showdown_link(body.name, body.code)
    except AccessError as err:
        raise refuse(err, 422) from None
    return {"linked": True, "coach": coach.display_name}
