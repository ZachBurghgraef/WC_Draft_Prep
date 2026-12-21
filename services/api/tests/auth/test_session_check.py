"""M1: Every API call checks the session issued at Discord sign-in (decision 11).
Seam: the HTTP API, through TestClient.
"""

import pytest

pytestmark = pytest.mark.todo("M1")


def test_rejects_a_request_with_no_session() -> None: ...


def test_rejects_an_expired_or_forged_session() -> None: ...


def test_accepts_a_valid_session_and_knows_the_coach() -> None: ...


def test_keeps_admin_only_endpoints_for_admins() -> None: ...
