import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))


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
