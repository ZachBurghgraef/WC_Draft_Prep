from __future__ import annotations

import asyncio
import contextlib
import logging
import os
from collections.abc import AsyncIterator
from functools import lru_cache
from typing import Any

from fastapi import APIRouter, BackgroundTasks, Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from rdflib import Graph
from rdflib.query import ResultRow
from sqlalchemy.exc import SQLAlchemyError

from wcd_api.access.routes import router as access_router
from wcd_api.battles.routes import router as battles_router
from wcd_api.home import router as home_router
from wcd_api.jobs import JobRegistry
from wcd_api.kg import build_graph, load_dex
from wcd_api.kg.query import query_local
from wcd_api.membership import current_coach
from wcd_api.not_built import NotBuiltYet, answer_not_built
from wcd_api.prep.routes import router as prep_router
from wcd_api.recommender.routes import router as recommender_router
from wcd_api.refusals import Refused, answer_refused
from wcd_api.schedule.routes import get_schedules
from wcd_api.schedule.routes import router as schedule_router
from wcd_api.season.routes import router as season_router
from wcd_api.stores import get_seasons, get_store

DEFAULT_CORS_ORIGINS = "http://localhost:3000"
PURGE_SECONDS = 10 * 60
PICK_TIMER_CHECK_SECONDS = 1
SCHEDULE_CHECK_SECONDS = 60

logger = logging.getLogger(__name__)


def cors_origins(env: str | None = None) -> list[str]:
    """Origins allowed to call the API from a browser: `WCD_CORS_ORIGINS`, comma-separated.

    Defaults to the local Next.js dev server. In production it's the site's URL on Vercel.
    """
    raw = os.environ.get("WCD_CORS_ORIGINS", DEFAULT_CORS_ORIGINS) if env is None else env
    return [origin.strip() for origin in raw.split(",") if origin.strip()]


async def purge_forever() -> None:
    while True:
        await asyncio.sleep(PURGE_SECONDS)
        try:
            await asyncio.to_thread(get_store().purge_expired)
        except SQLAlchemyError:
            logger.exception("Couldn't clear out expired records; trying again next time.")


async def run_pick_timers() -> None:
    """Skips Coaches whose Pick Timer ran out, whether or not anyone has the draft room open."""
    while True:
        await asyncio.sleep(PICK_TIMER_CHECK_SECONDS)
        try:
            await asyncio.to_thread(get_seasons().expire_turns)
        except FileNotFoundError as err:
            logger.warning("Seasons and drafts are off: %s", err)
            return
        except Exception:  # one bad draft mustn't stop every other draft's timer
            logger.exception("Couldn't check the pick timers; trying again in a second.")


def check_the_schedule() -> None:
    schedules, season_of = get_schedules(), get_seasons().season
    schedules.postpone_missed(season_of)
    schedules.settle_deadlines(season_of)


async def watch_the_schedule() -> None:
    """Postpones Matches that weren't played within their Match Window, and settles those whose
    Weekly Deadline passed."""
    while True:
        await asyncio.sleep(SCHEDULE_CHECK_SECONDS)
        try:
            await asyncio.to_thread(check_the_schedule)
        except FileNotFoundError:
            return  # seasons are off, which `run_pick_timers` reports
        except Exception:  # one bad Season mustn't stop the others for good
            logger.exception(
                "Couldn't check the match windows and deadlines; trying again in a minute."
            )


@contextlib.asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    """Clears out expired sessions, battle passes and the like at startup, then every few minutes
    (ADR 0011, ADR 0013). Keeps the Pick Timers of live Drafts, the Match Windows
    and the Weekly Deadlines."""
    await asyncio.to_thread(get_store().purge_expired)
    timers = [
        asyncio.create_task(watch())
        for watch in (purge_forever, run_pick_timers, watch_the_schedule)
    ]
    try:
        yield
    finally:
        for timer in timers:
            timer.cancel()


# The interactive docs list every endpoint, so they're off unless asked for (local work).
api_docs = bool(os.environ.get("WCD_API_DOCS"))
app = FastAPI(
    title="WC Draft League API",
    lifespan=lifespan,
    docs_url="/docs" if api_docs else None,
    redoc_url=None,
    openapi_url="/openapi.json" if api_docs else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins(),
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(Refused, answer_refused)

jobs = JobRegistry()

# Everything except /health, sign-in and invite previews needs a Coach's session (ADR 0007).
app.include_router(access_router)
app.include_router(season_router)
# Planned features that only answer "not built yet" so far.
app.add_exception_handler(NotBuiltYet, answer_not_built)
for planned in (schedule_router, battles_router, prep_router, recommender_router, home_router):
    app.include_router(planned)
signed_in = APIRouter(dependencies=[Depends(current_coach)])


@lru_cache(maxsize=1)
def graph() -> Graph:
    return build_graph(load_dex())


@jobs.handler("kg.rebuild")
def rebuild_graph(_: dict[str, Any]) -> dict[str, int]:
    graph.cache_clear()
    return {"triples": len(graph())}


class JobRequest(BaseModel):
    kind: str
    params: dict[str, Any] = {}


class SparqlRequest(BaseModel):
    query: str


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@signed_in.get("/jobs/kinds")
def job_kinds() -> list[str]:
    return jobs.kinds


@signed_in.post("/jobs", status_code=202)
def create_job(req: JobRequest, background: BackgroundTasks) -> dict[str, str]:
    try:
        job = jobs.create(req.kind, req.params)
    except KeyError:
        raise Refused("unknown-job-kind", f"Unknown job kind {req.kind!r}") from None
    background.add_task(jobs.run, job.id)
    return {"id": job.id, "status": job.status}


@signed_in.get("/jobs/{job_id}")
def get_job(job_id: str) -> dict[str, Any]:
    job = jobs.get(job_id)
    if job is None:
        raise Refused("unknown-job", "Job not found")
    return {
        "id": job.id,
        "kind": job.kind,
        "status": job.status,
        "result": job.result,
        "error": job.error,
    }


@signed_in.post("/kg/sparql")
def sparql(req: SparqlRequest) -> list[dict[str, str]]:
    """Read-only SPARQL SELECT over the Pokémon graph."""
    try:
        result = query_local(graph(), req.query)
    except Exception as exc:  # noqa: BLE001 - surface parse errors to the caller
        raise Refused("bad-query", str(exc)) from None
    if result.type != "SELECT":
        raise Refused("bad-query", "Only SELECT queries are supported")
    rows = [row for row in result if isinstance(row, ResultRow)]
    return [{str(k): str(v) for k, v in row.asdict().items()} for row in rows]


app.include_router(signed_in)
