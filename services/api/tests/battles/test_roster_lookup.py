"""M3: The Battle Server's plugins ask the API for the current Roster at login and at
team validation (decision 6). Seam: the HTTP API.
"""

import pytest

pytestmark = pytest.mark.todo("M3")


def test_returns_the_current_roster_for_a_showdown_username() -> None: ...


def test_reflects_free_agent_trades_immediately() -> None: ...


def test_unknown_username_is_refused() -> None: ...


def test_includes_tera_captains() -> None: ...
