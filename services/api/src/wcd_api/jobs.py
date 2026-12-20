"""Minimal in-process job runner.

The front end kicks off analysis work (replay parsing, matchup reports, graph
rebuilds) by POSTing a job and polling its status. This in-memory version is a
stand-in: swap it for a real queue (e.g. a Postgres-backed queue or a hosted
worker) once the hosting choice is made.
"""

from __future__ import annotations

import uuid
from collections.abc import Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime
from typing import Any, Literal

JobStatus = Literal["queued", "running", "succeeded", "failed"]


@dataclass
class Job:
    kind: str
    params: dict[str, Any]
    id: str = field(default_factory=lambda: uuid.uuid4().hex)
    status: JobStatus = "queued"
    result: Any = None
    error: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))


JobHandler = Callable[[dict[str, Any]], Any]


class JobRegistry:
    def __init__(self) -> None:
        self._handlers: dict[str, JobHandler] = {}
        self._jobs: dict[str, Job] = {}

    def handler(self, kind: str) -> Callable[[JobHandler], JobHandler]:
        def register(fn: JobHandler) -> JobHandler:
            self._handlers[kind] = fn
            return fn

        return register

    @property
    def kinds(self) -> list[str]:
        return sorted(self._handlers)

    def create(self, kind: str, params: dict[str, Any]) -> Job:
        if kind not in self._handlers:
            raise KeyError(kind)
        job = Job(kind=kind, params=params)
        self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> Job | None:
        return self._jobs.get(job_id)

    def run(self, job_id: str) -> None:
        job = self._jobs[job_id]
        job.status = "running"
        try:
            job.result = self._handlers[job.kind](job.params)
            job.status = "succeeded"
        except Exception as exc:  # noqa: BLE001 - report any failure on the job
            job.error = str(exc)
            job.status = "failed"
