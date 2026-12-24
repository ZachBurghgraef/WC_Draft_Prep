"""A stand-in for the Oracle storage bucket that holds backups, for tests only.

Like Oracle's write-only pre-authenticated request, the upload address can't read or list. The
other routes stand in for the bucket's owner, signed in to Oracle's website.
"""

from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request, Response

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
copies: dict[str, bytes] = {}


@app.put("/p/write-only/o/{name}")
async def put(name: str, request: Request) -> None:
    copies[name] = await request.body()


@app.get("/owner")
def names() -> list[str]:
    return sorted(copies)


@app.get("/owner/{name}")
def get(name: str) -> Response:
    if name not in copies:
        raise HTTPException(404)
    return Response(copies[name], media_type="application/octet-stream")
