"""Discord sign-in: swap an OAuth2 authorization code for the Discord user it belongs to.

The API, not the web app, talks to Discord, so the client secret lives in one place and the API
only ever trusts identities that Discord itself returned. Every URL is configurable, which is
how local development and tests point at the stand-in in `wcd_api.dev.fake_discord` instead.
"""

from __future__ import annotations

import contextlib
import os
from dataclasses import dataclass
from typing import Protocol

import httpx

from wcd_api.access.store import AccessError, DiscordIdentity

DISCORD_API_URL = "https://discord.com/api"


class DiscordClient(Protocol):
    def identify(self, code: str, redirect_uri: str) -> DiscordIdentity: ...


@dataclass(frozen=True)
class DiscordSettings:
    client_id: str
    client_secret: str
    api_url: str = DISCORD_API_URL

    @classmethod
    def from_env(cls) -> DiscordSettings | None:
        client_id = os.environ.get("DISCORD_CLIENT_ID")
        secret = os.environ.get("DISCORD_CLIENT_SECRET")
        if not client_id or not secret:
            return None
        return cls(client_id, secret, os.environ.get("DISCORD_API_URL", DISCORD_API_URL))


class HttpDiscordClient:
    def __init__(self, settings: DiscordSettings, http: httpx.Client | None = None) -> None:
        self._settings = settings
        self._http = http or httpx.Client(timeout=10)

    def identify(self, code: str, redirect_uri: str) -> DiscordIdentity:
        base = self._settings.api_url.rstrip("/")
        token = self._http.post(
            f"{base}/oauth2/token",
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": redirect_uri,
            },
            auth=(self._settings.client_id, self._settings.client_secret),
        )
        if token.status_code != 200:
            raise AccessError("discord-refused", "Discord didn't accept the sign-in. Try again.")
        access_token = token.json()["access_token"]
        try:
            me = self._http.get(
                f"{base}/users/@me", headers={"Authorization": f"Bearer {access_token}"}
            )
        finally:
            self._revoke(access_token)
        if me.status_code != 200:
            raise AccessError("discord-refused", "Discord didn't return your account. Try again.")
        user = me.json()
        return DiscordIdentity(
            id=str(user["id"]),
            username=str(user["username"]),
            display_name=str(user.get("global_name") or user["username"]),
        )

    def _revoke(self, access_token: str) -> None:
        """We only need to know who signed in, once. Otherwise Discord would keep honouring the
        token for about a week. Failing to cancel it doesn't undo the sign-in."""
        with contextlib.suppress(httpx.HTTPError):
            self._http.post(
                f"{self._settings.api_url.rstrip('/')}/oauth2/token/revoke",
                data={"token": access_token, "token_type_hint": "access_token"},
                auth=(self._settings.client_id, self._settings.client_secret),
            )
