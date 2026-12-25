"""The answer a planned feature gives until its milestone is built (`docs/PLAN.md`).

The skeleton's routes check who is asking, then raise `NotBuiltYet`; the site gets a 501 with the
same shape as every other refusal, plus the milestone. The functions behind them raise it too.
Building a feature means replacing its raise, and dropping it from `tests/test_skeleton.py`.
"""

from __future__ import annotations

from fastapi import Request
from fastapi.responses import JSONResponse


class NotBuiltYet(NotImplementedError):
    def __init__(self, feature: str, milestone: str) -> None:
        super().__init__(f"{feature}: not built yet ({milestone}).")
        self.milestone = milestone


async def answer_not_built(_: Request, err: Exception) -> JSONResponse:
    detail = {
        "code": "not-built-yet",
        "message": str(err),
        "milestone": err.milestone if isinstance(err, NotBuiltYet) else None,
    }
    return JSONResponse({"detail": detail}, status_code=501)
