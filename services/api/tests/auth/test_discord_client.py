"""M1: the API's Discord client against the local stand-in, which speaks Discord's OAuth2
endpoints. Proves the stand-in and the client agree, so swapping in real Discord is config only.
"""

from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi.testclient import TestClient

from wcd_api.access.discord import DiscordSettings, HttpDiscordClient
from wcd_api.access.store import AccessError
from wcd_api.dev import fake_discord

REDIRECT = "http://localhost:3000/auth/discord/callback"


def authorize(http: TestClient, username: str, redirect: str = REDIRECT) -> str:
    r = http.post(
        "/oauth2/authorize",
        data={"redirect_uri": redirect, "state": "s1", "username": username},
        follow_redirects=False,
    )
    query = parse_qs(urlparse(r.headers["location"]).query)
    assert query["state"] == ["s1"]
    return str(query["code"][0])


def client() -> tuple[TestClient, HttpDiscordClient]:
    http = TestClient(fake_discord.app)
    settings = DiscordSettings("id", "secret", api_url="http://testserver/api")
    return http, HttpDiscordClient(settings, http=http)


def test_code_becomes_the_same_discord_user_every_time() -> None:
    http, discord = client()
    first = discord.identify(authorize(http, "Misty"), REDIRECT)
    second = discord.identify(authorize(http, "misty"), REDIRECT)
    assert first.username == "misty"
    assert first.display_name == "Misty"
    assert first.id == second.id


def test_a_code_works_once_and_only_for_its_redirect_uri() -> None:
    http, discord = client()
    code = authorize(http, "misty")
    with pytest.raises(AccessError):
        discord.identify(code, "http://evil.example/cb")
    code = authorize(http, "misty")
    discord.identify(code, REDIRECT)
    with pytest.raises(AccessError):
        discord.identify(code, REDIRECT)


def test_the_access_token_is_cancelled_once_we_know_who_signed_in() -> None:
    http, discord = client()
    fake_discord._tokens.clear()
    discord.identify(authorize(http, "misty"), REDIRECT)
    assert fake_discord._tokens == {}


def test_sign_in_still_works_when_cancelling_the_token_fails() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path.endswith("/revoke"):
            raise httpx.ConnectError("down")
        if request.url.path.endswith("/token"):
            return httpx.Response(200, json={"access_token": "t"})
        return httpx.Response(200, json={"id": "1", "username": "misty", "global_name": None})

    http = httpx.Client(transport=httpx.MockTransport(handler))
    settings = DiscordSettings("id", "secret", api_url="http://discord.test/api")
    assert HttpDiscordClient(settings, http=http).identify("c", REDIRECT).display_name == "misty"


def test_cancel_returns_access_denied() -> None:
    http, _ = client()
    r = http.post(
        "/oauth2/authorize",
        data={"redirect_uri": REDIRECT, "state": "s1", "decision": "deny"},
        follow_redirects=False,
    )
    assert "error=access_denied" in r.headers["location"]


def test_the_sign_in_page_escapes_what_it_echoes() -> None:
    http, _ = client()
    page = http.get("/oauth2/authorize", params={"redirect_uri": '"><script>', "state": "x"}).text
    assert "<script>" not in page
