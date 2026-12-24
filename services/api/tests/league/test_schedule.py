"""M4: Schedule generator. Seam: coach list in, weeks of pairings out."""

import pytest

pytestmark = pytest.mark.todo("M4")


def test_round_robin_pairs_every_coach_once() -> None: ...


def test_nobody_plays_twice_in_a_week() -> None: ...


def test_odd_coach_count_gives_one_bye_per_week() -> None: ...


def test_admin_supplied_schedule_is_used_as_is() -> None: ...


def test_catch_up_week_follows_the_last_scheduled_week() -> None: ...


def test_a_rivalry_week_is_hidden_from_coaches_until_it_begins() -> None: ...
