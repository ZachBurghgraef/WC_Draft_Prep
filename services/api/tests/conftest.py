import sys
from collections.abc import Iterator
from datetime import date
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))

from access_fixtures import League, make_league
from match_fixtures import add_match, link_names
from room_fixtures import Room, waiting_room


def pytest_collection_modifyitems(items: list[pytest.Item]) -> None:
    """Skip tests marked `todo`: they describe a planned feature's contract until it's built.

    Mark a module with `pytestmark = pytest.mark.todo("M2")`. When the milestone starts,
    delete the marker and fill in the test bodies.
    """
    for item in items:
        marker = item.get_closest_marker("todo")
        if marker:
            milestone = marker.args[0] if marker.args else "later"
            item.add_marker(pytest.mark.skip(reason=f"todo ({milestone}): not built yet"))


@pytest.fixture
def league(tmp_path: Path) -> Iterator[League]:
    """A League with one Admin slot, served by the API on a fresh database (access_fixtures)."""
    yield from make_league(tmp_path)


@pytest.fixture
def waiting(league: League) -> Room:
    """A draft room whose Draft hasn't started (room_fixtures)."""
    return waiting_room(league)


@pytest.fixture
def room(waiting: Room) -> Room:
    assert waiting.admin("start") == "ok"
    return waiting


@pytest.fixture
def playing(room: Room) -> Room:
    """The Draft is over, both Coaches linked a Showdown name, and week 1 has their Match."""
    room.finish()
    link_names(room.league)
    add_match(room, 1, starts=date(2027, 1, 4))
    return room
