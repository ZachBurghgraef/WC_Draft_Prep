"""M3: Postgres-backed job table, part of the first deploy (decision 8).
Seam: the job registry, against a real Postgres.
"""

import pytest

pytestmark = pytest.mark.todo("M3")


def test_queued_job_survives_a_restart() -> None: ...


def test_only_one_worker_claims_a_job() -> None: ...


def test_failed_job_records_its_error() -> None: ...
