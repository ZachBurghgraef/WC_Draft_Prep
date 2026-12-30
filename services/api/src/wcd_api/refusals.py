"""How the API says no. Stores and rules raise a `Refused`, and one handler turns it into an answer
the site or the Battle Server can show, so a route never has to catch one."""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse


class Refused(Exception):
    """A refused step. `code` is stable and safe to show; the message is written for the person."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


# Any other code is a 404 if it starts with "unknown-", and a 409 if not.
STATUSES = {
    "unknown-job-kind": 400,
    "bad-query": 400,
    "signed-out": 401,
    "needs-battle-server-key": 401,
    "admins-only": 403,
    "network-not-open": 403,
    "discord-refused": 403,
    "needs-invite": 403,
    "already-in-league": 403,
    "invite-used": 403,
    "invite-expired": 403,
    "invite-revoked": 403,
    "bad-battle-ticket": 404,  # Caddy drops the connection on a 404
    "bad-showdown-name": 422,
    "bad-link-code": 422,
    "showdown-unavailable": 502,
    "not-configured": 503,
}


def status_of(code: str) -> int:
    return STATUSES.get(code, 404 if code.startswith("unknown-") else 409)


async def answer_refused(_: Request, err: Exception) -> JSONResponse:
    assert isinstance(err, Refused)
    status = status_of(err.code)
    headers = {"WWW-Authenticate": "Bearer"} if status == 401 else None
    detail = {"code": err.code, "message": str(err)}
    return JSONResponse({"detail": detail}, status_code=status, headers=headers)
