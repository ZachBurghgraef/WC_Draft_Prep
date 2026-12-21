"""M7: Draft recommender v1 (auxiliary spec). Seam: the recommend function,
given a board state and Roster.
"""

import pytest

pytestmark = pytest.mark.todo("M7")


def test_first_pick_is_the_highest_point_affordable_pokemon() -> None: ...


def test_picks_two_to_five_maximise_synergy() -> None: ...


def test_high_value_pokemon_on_the_board_overrides_synergy() -> None: ...


def test_picks_six_to_eight_fill_uncovered_weaknesses_within_budget() -> None: ...
