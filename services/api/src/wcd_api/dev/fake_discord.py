"""A stand-in for Discord's OAuth2 sign-in, for local development and end-to-end tests only.

It speaks the same four endpoints the site uses, so nothing else changes when the real Discord
app exists: set the site's `DISCORD_AUTHORIZE_URL` and the API's `DISCORD_API_URL` back to
Discord's (or unset them).

    GET  /oauth2/authorize   a page where you type any username to "be" that Discord user
    POST /api/oauth2/token   authorization code -> access token
    GET  /api/users/@me      access token -> user
    POST /api/oauth2/token/revoke   cancels an access token

Run it with `uv run uvicorn wcd_api.dev.fake_discord:app --port 8099`. The same username
always gets the same Discord id, so signing in twice as "misty" is the same account. Never
deploy it: anyone could sign in as anyone.
"""

from __future__ import annotations

import hashlib
import html
import secrets
from dataclasses import dataclass
from typing import Annotated
from urllib.parse import urlencode

from fastapi import FastAPI, Form, Header, HTTPException
from fastapi.responses import HTMLResponse, RedirectResponse

app = FastAPI(title="Fake Discord (local development only)")


@dataclass(frozen=True)
class FakeUser:
    id: str
    username: str
    global_name: str


_codes: dict[str, tuple[FakeUser, str]] = {}  # code -> (user, redirect_uri)
_tokens: dict[str, FakeUser] = {}


def user_for(username: str) -> FakeUser:
    name = username.strip().lower()[:32] or "coach"
    # Discord ids are 17 to 20 digit snowflakes; derive a stable one from the name.
    snowflake = str(int(hashlib.sha256(name.encode()).hexdigest()[:15], 16))
    return FakeUser(id=snowflake, username=name, global_name=username.strip()[:32] or name)


def _redirect(redirect_uri: str, **params: str) -> RedirectResponse:
    sep = "&" if "?" in redirect_uri else "?"
    return RedirectResponse(f"{redirect_uri}{sep}{urlencode(params)}", status_code=303)


@app.get("/oauth2/authorize", response_class=HTMLResponse)
def authorize_page(
    redirect_uri: str,
    state: str = "",
    client_id: str = "",
    scope: str = "identify",
) -> str:
    e = html.escape
    return f"""<!doctype html>
<html><head><title>Fake Discord sign-in</title></head>
<body style="font-family: sans-serif; max-width: 28rem; margin: 4rem auto">
  <h1>Fake Discord</h1>
  <p>Local stand-in for Discord sign-in. Type any username to sign in as that Discord user.</p>
  <p><small>App {e(client_id) or "(none)"} asks for: {e(scope)}</small></p>
  <form method="post" action="/oauth2/authorize">
    <input type="hidden" name="redirect_uri" value="{e(redirect_uri)}">
    <input type="hidden" name="state" value="{e(state)}">
    <label>Discord username <input name="username" required autofocus></label>
    <button type="submit" name="decision" value="allow">Authorize</button>
    <button type="submit" name="decision" value="deny" formnovalidate>Cancel</button>
  </form>
</body></html>"""


@app.post("/oauth2/authorize")
def authorize(
    redirect_uri: Annotated[str, Form()],
    state: Annotated[str, Form()] = "",
    username: Annotated[str, Form()] = "",
    decision: Annotated[str, Form()] = "allow",
) -> RedirectResponse:
    if decision != "allow":
        return _redirect(redirect_uri, error="access_denied", state=state)
    code = secrets.token_urlsafe(16)
    _codes[code] = (user_for(username), redirect_uri)
    return _redirect(redirect_uri, code=code, state=state)


@app.post("/api/oauth2/token")
def token(
    code: Annotated[str, Form()],
    redirect_uri: Annotated[str, Form()],
    grant_type: Annotated[str, Form()],
    authorization: Annotated[str | None, Header()] = None,
) -> dict[str, str | int]:
    if not authorization or not authorization.lower().startswith("basic "):
        raise HTTPException(401, {"error": "invalid_client"})
    entry = _codes.pop(code, None)  # codes are single use, like Discord's
    if grant_type != "authorization_code" or entry is None or entry[1] != redirect_uri:
        raise HTTPException(400, {"error": "invalid_grant"})
    access = secrets.token_urlsafe(16)
    _tokens[access] = entry[0]
    return {
        "access_token": access,
        "token_type": "Bearer",
        "expires_in": 604800,
        "scope": "identify",
    }


@app.post("/api/oauth2/token/revoke")
def revoke(token: Annotated[str, Form()]) -> dict[str, str]:
    _tokens.pop(token, None)
    return {}


@app.get("/api/users/@me")
def me(authorization: Annotated[str | None, Header()] = None) -> dict[str, str]:
    token = (authorization or "")[7:]
    user = _tokens.get(token)
    if user is None:
        raise HTTPException(401, {"message": "401: Unauthorized"})
    return {"id": user.id, "username": user.username, "global_name": user.global_name}


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
