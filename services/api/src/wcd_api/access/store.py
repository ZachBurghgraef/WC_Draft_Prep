"""League access: Coach Slots, Invite Links, Coach accounts and sessions (ADR 0007).

One deep module behind a small interface. An **Admin** creates a **Coach Slot** and an
**Invite Link** for it; whoever opens the link and signs in with Discord claims the slot and
gets an account; every later request carries a session. The **Battle Server** asks
`admission` at login, and `confirm_showdown_link` when a Coach proves they own a Showdown name.

Secrets (invite and session tokens) are only ever stored as SHA-256 hashes, so a copy of the
database can't be used to sign in or claim a slot. A Coach's Discord ID is stored only as a keyed
hash (ADR 0013): enough to recognize them, useless without the key, which is not in the database.
"""

from __future__ import annotations

import hashlib
import hmac
import ipaddress
import re
import secrets
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from threading import Lock
from typing import Any, Literal

from sqlalchemy import (
    Boolean,
    Column,
    ColumnElement,
    Connection,
    Engine,
    ForeignKey,
    Integer,
    Row,
    Select,
    String,
    Table,
    UniqueConstraint,
    insert,
    select,
    update,
)

from wcd_api.db import UtcDateTime, metadata
from wcd_api.prep.tables import prep_notes, prep_sets
from wcd_api.schedule.arrivals import note_arrival
from wcd_api.schedule.tables import (
    arrivals,
    availabilities,
    late_notices,
    match_offers,
    no_shows,
)
from wcd_api.season.tables import planner_boards, sign_ups

INVITE_LIFETIME = timedelta(days=7)
DEAD_INVITE_KEPT = timedelta(days=30)  # so an old link can still say why it stopped working
SESSION_LIFETIME = timedelta(days=30)
LINK_CODE_LIFETIME = timedelta(minutes=30)
LINK_CODE_LENGTH = 6
BATTLE_TICKET_LIFETIME = timedelta(minutes=1)  # only has to survive one redirect
BATTLE_PASS_LIFETIME = timedelta(hours=12)
LINK_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I to misread


leagues = Table(
    "league",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("name", String(100), nullable=False),
    Column("created_at", UtcDateTime, nullable=False),
)

coaches = Table(
    "coach",
    metadata,
    Column("id", Integer, primary_key=True),
    # HMAC of the Discord ID. A plain hash could be reversed by trying known Discord IDs.
    Column("discord_id_hash", String(64), nullable=False, unique=True),
    Column("discord_username", String(64), nullable=False),
    Column("display_name", String(64), nullable=False),
    # Showdown's user id (lowercase letters and digits): what the Battle Server sees at login.
    Column("showdown_userid", String(18), unique=True),
    Column("created_at", UtcDateTime, nullable=False),
)

slots = Table(
    "coach_slot",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("league_id", ForeignKey("league.id"), nullable=False),
    Column("label", String(64), nullable=False),
    Column("is_admin", Boolean, nullable=False, default=False),
    Column("coach_id", ForeignKey("coach.id")),
    Column("claimed_at", UtcDateTime),
    UniqueConstraint("league_id", "coach_id", name="one_slot_per_coach_per_league"),
)

invites = Table(
    "invite",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("slot_id", ForeignKey("coach_slot.id"), nullable=False),
    Column("token_hash", String(64), nullable=False, unique=True),
    Column("created_at", UtcDateTime, nullable=False),
    Column("expires_at", UtcDateTime, nullable=False),
    Column("used_at", UtcDateTime),
    Column("revoked_at", UtcDateTime),
)

# A Coach asking to link a Showdown username, waiting for the name's owner to type the code on
# the Battle Server. Many Coaches may ask for the same name; only the owner can confirm one.
link_requests = Table(
    "showdown_link_request",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("coach_id", ForeignKey("coach.id"), nullable=False),
    Column("showdown_userid", String(18), nullable=False),
    Column("code_hash", String(64), nullable=False),
    Column("created_at", UtcDateTime, nullable=False),
    Column("expires_at", UtcDateTime, nullable=False),
)

sessions = Table(
    "session",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("coach_id", ForeignKey("coach.id"), nullable=False),
    Column("token_hash", String(64), nullable=False, unique=True),
    Column("created_at", UtcDateTime, nullable=False),
    Column("expires_at", UtcDateTime, nullable=False),
)

# How a Coach's browser gets through to the Battle Server (ADR 0011). The site hands it a ticket;
# presenting the ticket lets in the network it came from. Passes are not a table: they say where a
# Coach is, so they live only in memory (see BattlePasses).
battle_tickets = Table(
    "battle_ticket",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("session_id", ForeignKey("session.id"), nullable=False),
    Column("token_hash", String(64), nullable=False, unique=True),
    Column("expires_at", UtcDateTime, nullable=False),
)


def _new_id(key: Any) -> int:
    """The id of a just-inserted row."""
    assert key is not None
    return int(key[0])


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def showdown_id(name: str) -> str:
    """Showdown's `toID`: lowercase, letters and digits only."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def client_network(address: str, *, allow_private: bool = False) -> str | None:
    """The network a battle pass covers: one IPv4 address, or an IPv6 /64 (one household; devices
    change address within it). None for anything that isn't a public address: seeing one means a
    proxy or Docker is hiding the real client, and a pass for it would let everyone in."""
    try:
        ip = ipaddress.ip_address(address)
    except ValueError:
        return None
    if isinstance(ip, ipaddress.IPv6Address) and ip.ipv4_mapped:
        ip = ip.ipv4_mapped
    if not (ip.is_global or allow_private):
        return None
    prefix = 32 if ip.version == 4 else 64
    return str(ipaddress.ip_network((ip, prefix), strict=False))


class BattlePasses:
    """Which networks may reach the Battle Server, and through which sign-in session.

    A Coach's address is personal, so it's never written down: only a keyed hash is kept, only in
    this process's memory, and the key is made at startup. A restart ends every pass."""

    def __init__(self) -> None:
        self._key = secrets.token_bytes(32)
        self._lock = Lock()
        self._expiry: dict[tuple[bytes, int], datetime] = {}

    def _digest(self, network: str) -> bytes:
        return hashlib.blake2b(network.encode(), key=self._key).digest()

    def add(self, network: str, session_id: int, expires_at: datetime) -> None:
        with self._lock:
            self._expiry[self._digest(network), session_id] = expires_at

    def sessions_for(self, network: str, now: datetime) -> list[int]:
        """Sessions with a live pass for this network."""
        digest = self._digest(network)
        with self._lock:
            return [s for (d, s), end in self._expiry.items() if d == digest and end > now]

    def forget_expired(self, now: datetime) -> None:
        with self._lock:
            self._expiry = {k: end for k, end in self._expiry.items() if end > now}

    def end(self, session_id: int) -> None:
        with self._lock:
            self._expiry = {k: end for k, end in self._expiry.items() if k[1] != session_id}


class AccessError(Exception):
    """A refused access step. `code` is stable and safe to show (the web app maps it to text)."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class DiscordIdentity:
    id: str
    username: str
    display_name: str


@dataclass(frozen=True)
class SlotInfo:
    id: int
    league_id: int
    league_name: str
    label: str
    is_admin: bool
    coach_id: int | None
    coach_name: str | None


InviteStatus = Literal["valid", "used", "expired", "revoked"]


@dataclass(frozen=True)
class InviteInfo:
    """What an Invite Link page may show before sign-in. Never includes the token."""

    status: InviteStatus
    league_name: str
    slot_label: str
    expires_at: datetime


@dataclass(frozen=True)
class CreatedInvite:
    token: str
    slot_id: int
    expires_at: datetime


@dataclass(frozen=True)
class Coach:
    id: int
    discord_username: str
    display_name: str
    showdown_userid: str | None
    slots: tuple[SlotInfo, ...]

    def is_admin_of(self, league_id: int) -> bool:
        return any(s.league_id == league_id and s.is_admin for s in self.slots)


@dataclass(frozen=True)
class ShowdownLinkRequest:
    showdown_userid: str
    code: str
    expires_at: datetime


@dataclass(frozen=True)
class SignIn:
    session_token: str
    coach: Coach
    claimed_slot: SlotInfo | None


Clock = Callable[[], datetime]


def utc_now() -> datetime:
    return datetime.now(UTC)


class AccessStore:
    def __init__(self, engine: Engine, *, id_key: str, clock: Clock = utc_now) -> None:
        """`engine`'s database must be up to date (`wcd_api.db.bring_up_to_date`). `id_key`
        scrambles Discord IDs: lose or change it and nobody's account is recognized."""
        if not id_key:
            raise ValueError("id_key is empty")
        self._engine = engine
        self._id_key = id_key.encode()
        self._now = clock
        self._passes = BattlePasses()

    # --- Admin setup -------------------------------------------------------------------------

    def create_league(self, name: str, admin_slot_label: str = "Admin") -> tuple[int, int]:
        """Create a League with one Admin Coach Slot. Returns (league id, admin slot id)."""
        with self._engine.begin() as db:
            league_id = _new_id(
                db.execute(
                    insert(leagues).values(name=name, created_at=self._now())
                ).inserted_primary_key
            )
            slot_id = _new_id(
                db.execute(
                    insert(slots).values(league_id=league_id, label=admin_slot_label, is_admin=True)
                ).inserted_primary_key
            )
        return league_id, slot_id

    def create_slot(self, league_id: int, label: str, *, is_admin: bool = False) -> SlotInfo:
        with self._engine.begin() as db:
            if db.execute(select(leagues.c.id).where(leagues.c.id == league_id)).first() is None:
                raise AccessError("unknown-league", "No such league.")
            slot_id = _new_id(
                db.execute(
                    insert(slots).values(league_id=league_id, label=label, is_admin=is_admin)
                ).inserted_primary_key
            )
        return self.slot(slot_id)

    def slots_in(self, league_id: int) -> list[SlotInfo]:
        with self._engine.connect() as db:
            rows = db.execute(self._slot_query().where(slots.c.league_id == league_id)).all()
        return [self._slot_info(r) for r in rows]

    def slot(self, slot_id: int) -> SlotInfo:
        with self._engine.connect() as db:
            row = db.execute(self._slot_query().where(slots.c.id == slot_id)).first()
        if row is None:
            raise AccessError("unknown-slot", "No such coach slot.")
        return self._slot_info(row)

    def create_invite(self, slot_id: int, lifetime: timedelta = INVITE_LIFETIME) -> CreatedInvite:
        """A one-time Invite Link for an unclaimed slot. Revokes the slot's older live invites,
        so at most one link per slot works at a time."""
        slot = self.slot(slot_id)
        if slot.coach_id is not None:
            raise AccessError("slot-claimed", "This slot already has a coach.")
        token = secrets.token_urlsafe(32)
        now = self._now()
        expires = now + lifetime
        with self._engine.begin() as db:
            db.execute(
                update(invites)
                .where(invites.c.slot_id == slot_id)
                .where(invites.c.used_at.is_(None))
                .where(invites.c.revoked_at.is_(None))
                .values(revoked_at=now)
            )
            db.execute(
                insert(invites).values(
                    slot_id=slot_id, token_hash=_hash(token), created_at=now, expires_at=expires
                )
            )
        return CreatedInvite(token=token, slot_id=slot_id, expires_at=expires)

    def revoke_invites(self, slot_id: int) -> int:
        """Revoke every live invite for a slot. Returns how many were revoked."""
        with self._engine.begin() as db:
            result = db.execute(
                update(invites)
                .where(invites.c.slot_id == slot_id)
                .where(invites.c.used_at.is_(None))
                .where(invites.c.revoked_at.is_(None))
                .values(revoked_at=self._now())
            )
        return int(result.rowcount)

    # --- Invite Links ------------------------------------------------------------------------

    def invite_info(self, token: str) -> InviteInfo:
        with self._engine.connect() as db:
            row = db.execute(
                select(invites, slots.c.label, leagues.c.name)
                .join(slots, slots.c.id == invites.c.slot_id)
                .join(leagues, leagues.c.id == slots.c.league_id)
                .where(invites.c.token_hash == _hash(token))
            ).first()
        if row is None:
            raise AccessError("unknown-invite", "This invite link isn't valid.")
        return InviteInfo(
            status=self._invite_status(row.used_at, row.revoked_at, row.expires_at),
            league_name=row.name,
            slot_label=row.label,
            expires_at=row.expires_at,
        )

    # --- Sign-in -----------------------------------------------------------------------------

    def sign_in(self, identity: DiscordIdentity, invite_token: str | None = None) -> SignIn:
        """Sign in a Discord account that Discord has already verified.

        With an invite: claim its slot (creating the account if it's new). Without one: only an
        existing account may sign in, because accounts are created only through invites.
        """
        claimed: SlotInfo | None = None
        with self._engine.begin() as db:
            coach_id = db.execute(
                select(coaches.c.id).where(coaches.c.discord_id_hash == self._id_hash(identity.id))
            ).scalar_one_or_none()

            if invite_token is not None:
                claimed_id, coach_id = self._claim(db, identity, invite_token, coach_id)
            elif coach_id is None:
                raise AccessError(
                    "needs-invite",
                    "There's no account for this Discord user. Ask a league admin for an invite.",
                )
            else:
                claimed_id = None
                db.execute(
                    update(coaches)
                    .where(coaches.c.id == coach_id)
                    .values(discord_username=identity.username, display_name=identity.display_name)
                )

            token = secrets.token_urlsafe(32)
            now = self._now()
            db.execute(
                insert(sessions).values(
                    coach_id=coach_id,
                    token_hash=_hash(token),
                    created_at=now,
                    expires_at=now + SESSION_LIFETIME,
                )
            )
        if claimed_id is not None:
            claimed = self.slot(claimed_id)
        return SignIn(session_token=token, coach=self._coach(coach_id), claimed_slot=claimed)

    def _claim(
        self, db: Connection, identity: DiscordIdentity, invite_token: str, coach_id: int | None
    ) -> tuple[int, int]:
        now = self._now()
        row = db.execute(
            select(invites, slots.c.league_id, slots.c.coach_id.label("slot_coach"))
            .join(slots, slots.c.id == invites.c.slot_id)
            .where(invites.c.token_hash == _hash(invite_token))
        ).first()
        if row is None:
            raise AccessError("unknown-invite", "This invite link isn't valid.")
        status = self._invite_status(row.used_at, row.revoked_at, row.expires_at)
        if status != "valid":
            raise AccessError(f"invite-{status}", f"This invite link has been {status}.")
        if row.slot_coach is not None:
            raise AccessError("slot-claimed", "This slot already has a coach.")

        if coach_id is not None:
            holds = db.execute(
                select(slots.c.id)
                .where(slots.c.league_id == row.league_id)
                .where(slots.c.coach_id == coach_id)
            ).first()
            if holds is not None:
                raise AccessError(
                    "already-in-league", "This Discord account already holds a slot in the league."
                )
        else:
            coach_id = _new_id(
                db.execute(
                    insert(coaches).values(
                        discord_id_hash=self._id_hash(identity.id),
                        discord_username=identity.username,
                        display_name=identity.display_name,
                        created_at=now,
                    )
                ).inserted_primary_key
            )

        # One-time: only the first request to mark the invite used wins a race.
        used = db.execute(
            update(invites)
            .where(invites.c.id == row.id)
            .where(invites.c.used_at.is_(None))
            .where(invites.c.revoked_at.is_(None))
            .values(used_at=now)
        )
        taken = db.execute(
            update(slots)
            .where(slots.c.id == row.slot_id)
            .where(slots.c.coach_id.is_(None))
            .values(coach_id=coach_id, claimed_at=now)
        )
        if used.rowcount != 1 or taken.rowcount != 1:
            raise AccessError("invite-used", "This invite link has been used.")
        return int(row.slot_id), coach_id

    # --- Sessions ----------------------------------------------------------------------------

    def coach_for_session(self, token: str) -> Coach | None:
        """The Coach a session token belongs to, or None if it's unknown or expired."""
        with self._engine.connect() as db:
            row = db.execute(
                select(sessions.c.coach_id, sessions.c.expires_at).where(
                    sessions.c.token_hash == _hash(token)
                )
            ).first()
        if row is None or row.expires_at <= self._now():
            return None
        return self._coach(row.coach_id)

    def sign_out(self, token: str) -> None:
        with self._engine.begin() as db:
            self._end_sessions(db, sessions.c.token_hash == _hash(token))

    def _end_sessions(self, db: Connection, which: ColumnElement[bool]) -> None:
        """Delete sessions with their battle tickets and pass. Always delete sessions through here:
        the database may reuse a deleted session's id, and the new one would inherit its pass."""
        ids = db.execute(select(sessions.c.id).where(which)).scalars().all()
        db.execute(battle_tickets.delete().where(battle_tickets.c.session_id.in_(ids)))
        db.execute(sessions.delete().where(sessions.c.id.in_(ids)))
        for session_id in ids:
            self._passes.end(session_id)

    # --- Reaching the Battle Server (ADR 0011) -------------------------------------------------

    def create_battle_ticket(self, session_token: str) -> str:
        """A one-time ticket the Coach's browser swaps for a battle pass."""
        ticket = secrets.token_urlsafe(32)
        now = self._now()
        with self._engine.begin() as db:
            session_id = db.execute(
                select(sessions.c.id)
                .where(sessions.c.token_hash == _hash(session_token))
                .where(sessions.c.expires_at > now)
            ).scalar_one_or_none()
            if session_id is None:
                raise AccessError("signed-out", "Sign in first.")
            db.execute(
                insert(battle_tickets).values(
                    session_id=session_id,
                    token_hash=_hash(ticket),
                    expires_at=now + BATTLE_TICKET_LIFETIME,
                )
            )
        return ticket

    def use_battle_ticket(self, ticket: str, network: str | None) -> None:
        """Spend a ticket and let its Coach's network reach the Battle Server for a while."""
        now = self._now()
        with self._engine.begin() as db:
            row = db.execute(
                select(battle_tickets.c.id, battle_tickets.c.session_id)
                .where(battle_tickets.c.token_hash == _hash(ticket))
                .where(battle_tickets.c.expires_at > now)
            ).first()
            # One-time: only the request that deletes the ticket may use it.
            if (
                row is None
                or db.execute(battle_tickets.delete().where(battle_tickets.c.id == row.id)).rowcount
                != 1
            ):
                raise AccessError("bad-battle-ticket", "This ticket was used or has expired.")
        if network is None:
            raise AccessError("hidden-address", "The server can't see this browser's address.")
        self._passes.add(network, row.session_id, now + BATTLE_PASS_LIFETIME)

    def may_reach_battle_server(self, network: str | None) -> bool:
        """Whether a signed-in Coach who still holds a Coach Slot has a pass for this network."""
        if network is None:
            return False
        now = self._now()
        session_ids = self._passes.sessions_for(network, now)
        if not session_ids:
            return False
        with self._engine.connect() as db:
            row = db.execute(
                select(sessions.c.id)
                .join(slots, slots.c.coach_id == sessions.c.coach_id)
                .where(sessions.c.id.in_(session_ids))
                .where(sessions.c.expires_at > now)
            ).first()
        return row is not None

    # --- Forgetting people (ADR 0013) ----------------------------------------------------------

    def remove_from_slot(self, slot_id: int) -> None:
        """Take a Coach out of a slot, which is then open for a new invite. If it was their last
        slot, their account and everything stored about them is deleted."""
        with self._engine.begin() as db:
            self._lock_leagues(db, slots.c.id == slot_id)
            slot = db.execute(select(slots).where(slots.c.id == slot_id)).first()
            if slot is None:
                raise AccessError("unknown-slot", "No such coach slot.")
            if slot.coach_id is None:
                raise AccessError("slot-open", "This slot has no coach.")
            self._keep_an_admin(db, slot)
            self._open_slots(db, slots.c.id == slot_id)
            left = db.execute(select(slots.c.id).where(slots.c.coach_id == slot.coach_id)).first()
            if left is None:
                self._forget(db, slot.coach_id)

    def delete_account(self, coach_id: int) -> None:
        """Delete a Coach's account at their own request, opening every slot they held."""
        with self._engine.begin() as db:
            self._lock_leagues(db, slots.c.coach_id == coach_id)
            for slot in db.execute(select(slots).where(slots.c.coach_id == coach_id)).all():
                self._keep_an_admin(db, slot)
            self._open_slots(db, slots.c.coach_id == coach_id)
            self._forget(db, coach_id)

    def purge_expired(self) -> None:
        """Delete what no longer does anything. The API runs this at startup and on a timer."""
        now = self._now()
        self._passes.forget_expired(now)
        with self._engine.begin() as db:
            db.execute(battle_tickets.delete().where(battle_tickets.c.expires_at <= now))
            self._end_sessions(db, sessions.c.expires_at <= now)
            db.execute(link_requests.delete().where(link_requests.c.expires_at <= now))
            db.execute(invites.delete().where(invites.c.expires_at <= now - DEAD_INVITE_KEPT))

    @staticmethod
    def _lock_leagues(db: Connection, which: ColumnElement[bool]) -> None:
        """Make other removals in these slots' Leagues wait for this one. Otherwise two Admins
        leaving at the same moment would each see the other and both go. A write that changes
        nothing, because SQLite has no SELECT ... FOR UPDATE; it must come before any read."""
        held = select(slots.c.league_id).where(which)
        db.execute(update(leagues).where(leagues.c.id.in_(held)).values(name=leagues.c.name))

    @staticmethod
    def _keep_an_admin(db: Connection, slot: Row[Any]) -> None:
        """Refuse to remove a League's only Admin: nobody could invite anyone afterwards."""
        if not slot.is_admin:
            return
        other = db.execute(
            select(slots.c.id)
            .where(slots.c.league_id == slot.league_id)
            .where(slots.c.is_admin.is_(True))
            .where(slots.c.coach_id.is_not(None))
            .where(slots.c.id != slot.id)
        ).first()
        if other is None:
            raise AccessError("last-admin", "This is the league's only admin. Add another first.")

    @staticmethod
    def _open_slots(db: Connection, which: ColumnElement[bool]) -> None:
        """The slot keeps its place in the Season and its Roster for whoever claims it next, but
        not the Coach's own plans, or when they were free to play."""
        held = select(slots.c.id).where(which)
        for table in (
            planner_boards,
            sign_ups,
            prep_sets,
            prep_notes,
            availabilities,
            late_notices,
            match_offers,
            arrivals,
            no_shows,
        ):
            db.execute(table.delete().where(table.c.slot_id.in_(held)))
        db.execute(update(slots).where(which).values(coach_id=None, claimed_at=None))

    def _forget(self, db: Connection, coach_id: int) -> None:
        self._end_sessions(db, sessions.c.coach_id == coach_id)
        db.execute(link_requests.delete().where(link_requests.c.coach_id == coach_id))
        db.execute(coaches.delete().where(coaches.c.id == coach_id))

    # --- Showdown username and the Battle Server -----------------------------------------------

    def request_showdown_link(self, coach_id: int, name: str) -> ShowdownLinkRequest:
        """Start linking a Showdown username: returns a one-time code that only the name's owner
        can use, by logging in to the Battle Server as that name and typing `/leaguelink CODE`.
        Nothing changes until then, so claiming someone else's name gets nowhere and blocks
        nobody. A new request replaces the Coach's older ones."""
        userid = showdown_id(name)
        if not 1 <= len(userid) <= 18:
            raise AccessError(
                "bad-showdown-name", "A Showdown username has 1 to 18 letters or digits."
            )
        code = "".join(secrets.choice(LINK_CODE_ALPHABET) for _ in range(LINK_CODE_LENGTH))
        now = self._now()
        expires = now + LINK_CODE_LIFETIME
        with self._engine.begin() as db:
            db.execute(link_requests.delete().where(link_requests.c.coach_id == coach_id))
            db.execute(
                insert(link_requests).values(
                    coach_id=coach_id,
                    showdown_userid=userid,
                    code_hash=_hash(code),
                    created_at=now,
                    expires_at=expires,
                )
            )
        return ShowdownLinkRequest(showdown_userid=userid, code=code, expires_at=expires)

    def confirm_showdown_link(self, name: str, code: str) -> Coach:
        """Called by the Battle Server when a logged-in, registered Showdown user types the code.
        Showdown has already proven they own the name, so the link is made, and moved away from
        any other Coach who had it."""
        userid = showdown_id(name)
        now = self._now()
        with self._engine.begin() as db:
            row = db.execute(
                select(link_requests.c.id, link_requests.c.coach_id)
                .where(link_requests.c.showdown_userid == userid)
                .where(link_requests.c.code_hash == _hash(code.strip().upper()))
                .where(link_requests.c.expires_at > now)
            ).first()
            if row is None:
                raise AccessError(
                    "bad-link-code",
                    "That code doesn't match a link request for this name, or it expired.",
                )
            db.execute(
                update(coaches)
                .where(coaches.c.showdown_userid == userid)
                .values(showdown_userid=None)
            )
            db.execute(
                update(coaches).where(coaches.c.id == row.coach_id).values(showdown_userid=userid)
            )
            db.execute(link_requests.delete().where(link_requests.c.coach_id == row.coach_id))
        return self._coach(row.coach_id)

    def pending_showdown_link(self, coach_id: int) -> tuple[str, datetime] | None:
        """The Showdown user id a Coach is still waiting to confirm, and when its code expires."""
        with self._engine.connect() as db:
            row = db.execute(
                select(link_requests.c.showdown_userid, link_requests.c.expires_at)
                .where(link_requests.c.coach_id == coach_id)
                .where(link_requests.c.expires_at > self._now())
            ).first()
        return (row.showdown_userid, row.expires_at) if row else None

    def admission(self, name: str) -> str:
        """What the Battle Server should do with a registered Showdown login (ADR 0010):
        "admitted" if the name is linked to a Coach who holds a Coach Slot, "pending" if such a
        Coach has asked to link it and may be about to type the code, else "refused"."""
        userid = showdown_id(name)
        if not userid:
            return "refused"
        with self._engine.begin() as db:
            linked = db.execute(
                select(slots.c.id)
                .join(coaches, coaches.c.id == slots.c.coach_id)
                .where(coaches.c.showdown_userid == userid)
            ).scalars()
            if held := linked.all():
                note_arrival(db, held, self._now())
                return "admitted"
            pending = db.execute(
                select(link_requests.c.id)
                .join(slots, slots.c.coach_id == link_requests.c.coach_id)
                .where(link_requests.c.showdown_userid == userid)
                .where(link_requests.c.expires_at > self._now())
            ).first()
        return "pending" if pending is not None else "refused"

    # --- Helpers -----------------------------------------------------------------------------

    def _id_hash(self, discord_id: str) -> str:
        return hmac.new(self._id_key, discord_id.encode(), hashlib.sha256).hexdigest()

    def _invite_status(
        self, used_at: datetime | None, revoked_at: datetime | None, expires_at: datetime
    ) -> InviteStatus:
        if used_at is not None:
            return "used"
        if revoked_at is not None:
            return "revoked"
        if expires_at <= self._now():
            return "expired"
        return "valid"

    @staticmethod
    def _slot_query() -> Select[Any]:
        return (
            select(slots, leagues.c.name.label("league_name"), coaches.c.display_name)
            .join(leagues, leagues.c.id == slots.c.league_id)
            .outerjoin(coaches, coaches.c.id == slots.c.coach_id)
            .order_by(slots.c.id)
        )

    @staticmethod
    def _slot_info(row: Row[Any]) -> SlotInfo:
        r = row._mapping
        return SlotInfo(
            id=r["id"],
            league_id=r["league_id"],
            league_name=r["league_name"],
            label=r["label"],
            is_admin=bool(r["is_admin"]),
            coach_id=r["coach_id"],
            coach_name=r["display_name"],
        )

    def _coach(self, coach_id: int) -> Coach:
        with self._engine.connect() as db:
            row = db.execute(select(coaches).where(coaches.c.id == coach_id)).one()
            slot_rows = db.execute(self._slot_query().where(slots.c.coach_id == coach_id)).all()
        return Coach(
            id=row.id,
            discord_username=row.discord_username,
            display_name=row.display_name,
            showdown_userid=row.showdown_userid,
            slots=tuple(self._slot_info(r) for r in slot_rows),
        )
