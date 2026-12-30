"""Shared fixtures for league access: an API client on a fresh database, with Discord replaced
by a stand-in where the authorization code names the user (`"as:misty"` signs in as misty)."""

from __future__ import annotations

from collections.abc import Iterator
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import ClassVar

from draft_fixtures import DEFAULT_TIER_LIST, DRAFT_DEX
from fastapi.testclient import TestClient
from sqlalchemy import Engine, create_engine

from wcd_api import main
from wcd_api.access import routes
from wcd_api.access.store import AccessError, AccessStore, DiscordIdentity
from wcd_api.battles.replays import PublicReplay, ReplayError
from wcd_api.battles.routes import get_battles, get_replay_site, get_scrimmages
from wcd_api.battles.scrimmages import ScrimmageResults
from wcd_api.battles.store import BattleStore
from wcd_api.db import bring_up_to_date
from wcd_api.dev.fake_discord import user_for
from wcd_api.schedule.routes import get_schedules
from wcd_api.schedule.store import ScheduleStore
from wcd_api.season.format import FormatData, format_from_dex
from wcd_api.season.store import SeasonStore
from wcd_api.stores import get_seasons, get_store

REDIRECT_URI = "http://localhost:3000/auth/discord/callback"
BATTLE_SERVER_KEY = "test-battle-server-key"


class FakeDiscord:
    def identify(self, code: str, redirect_uri: str) -> DiscordIdentity:
        if not code.startswith("as:") or redirect_uri != REDIRECT_URI:
            raise AccessError("discord-refused", "Discord didn't accept the sign-in.")
        u = user_for(code[3:])
        return DiscordIdentity(id=u.id, username=u.username, display_name=u.global_name)


class FakeReplaySite:
    """Replays by id. Tests put theirs in `replays`."""

    replays: ClassVar[dict[str, str]] = {}

    def fetch(self, replay_id: str) -> PublicReplay:
        if replay_id not in self.replays:
            raise ReplayError("unknown-replay", "Showdown doesn't have that replay.")
        at = datetime(2027, 1, 3, tzinfo=UTC)
        return PublicReplay(replay_id, "gen9draft", at, self.replays[replay_id])


@dataclass
class Clock:
    now: datetime = field(default_factory=lambda: datetime(2027, 1, 4, 12, tzinfo=UTC))

    def __call__(self) -> datetime:
        return self.now

    def advance(self, delta: timedelta) -> None:
        self.now += delta


@dataclass
class League:
    client: TestClient
    store: AccessStore
    clock: Clock
    league_id: int
    admin_slot_id: int
    engine: Engine
    seasons: SeasonStore
    _admin: dict[str, str] | None = None

    def sign_in(self, username: str, invite: str | None = None) -> tuple[int, dict[str, object]]:
        r = self.client.post(
            "/auth/discord",
            json={"code": f"as:{username}", "redirect_uri": REDIRECT_URI, "invite": invite},
        )
        return r.status_code, r.json()

    def session(self, username: str, invite: str | None = None) -> dict[str, str]:
        status, body = self.sign_in(username, invite)
        assert status == 200, body
        return {"Authorization": f"Bearer {body['session_token']}"}

    def admin(self) -> dict[str, str]:
        """Headers for the league's first Admin ("zach"), signed in once through the admin
        slot's invite."""
        if self._admin is None:
            self._admin = self.session("zach", self.store.create_invite(self.admin_slot_id).token)
        return self._admin

    def coach(self, username: str) -> tuple[int, dict[str, str]]:
        """A Coach who claimed a new slot. Returns (slot id, headers)."""
        slot, invite = self.new_invite(f"{username}'s slot")
        return slot, self.session(username, invite)

    def new_invite(self, label: str = "Slot 2") -> tuple[int, str]:
        """An Admin creates a Coach Slot and its Invite Link. Returns (slot id, token)."""
        slot = self.client.post(
            f"/admin/leagues/{self.league_id}/slots", json={"label": label}, headers=self.admin()
        ).json()
        r = self.client.post(f"/admin/slots/{slot['id']}/invite", headers=self.admin())
        return int(slot["id"]), str(r.json()["token"])


def make_league(tmp_path: Path, format_: FormatData | None = None) -> Iterator[League]:
    clock = Clock()
    engine = create_engine(f"sqlite:///{tmp_path / 'wcd.sqlite3'}")
    bring_up_to_date(engine)
    store = AccessStore(engine, id_key="test-id-key", clock=clock)
    league_id, admin_slot = store.create_league("WC Draft League")
    main.app.dependency_overrides[get_store] = lambda: store
    format_ = format_ or format_from_dex(DRAFT_DEX, DEFAULT_TIER_LIST)
    seasons = SeasonStore(engine, format_, clock=clock)
    main.app.dependency_overrides[get_seasons] = lambda: seasons
    schedules = ScheduleStore(engine, clock=clock)
    main.app.dependency_overrides[get_schedules] = lambda: schedules
    battles = BattleStore(engine, seasons, format_, clock=clock)
    main.app.dependency_overrides[get_battles] = lambda: battles
    scrimmages = ScrimmageResults(engine, clock=clock)
    main.app.dependency_overrides[get_scrimmages] = lambda: scrimmages
    main.app.dependency_overrides[get_replay_site] = FakeReplaySite
    main.app.dependency_overrides[routes.get_discord] = FakeDiscord
    main.app.dependency_overrides[routes.battle_server_key] = lambda: BATTLE_SERVER_KEY
    try:
        yield League(TestClient(main.app), store, clock, league_id, admin_slot, engine, seasons)
    finally:
        main.app.dependency_overrides.clear()
