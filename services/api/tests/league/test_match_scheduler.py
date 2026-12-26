"""M4: Match scheduling. Seam: two Availabilities and a Weekly Deadline in, outcome out."""

import pytest

pytestmark = pytest.mark.todo("M4")


def test_overlapping_availability_proposes_a_time() -> None: ...


def test_no_overlap_postpones_automatically() -> None: ...


def test_missing_the_deadline_is_a_forfeit_with_differential_penalty() -> None: ...


def test_both_missing_the_deadline_is_a_double_forfeit() -> None: ...


def test_match_not_played_in_its_window_is_postponed() -> None: ...


def test_admin_may_force_a_forfeit_after_more_than_two_postponements() -> None: ...


def test_no_show_alerts_the_admins() -> None: ...


def test_only_the_two_coaches_can_change_a_match() -> None: ...


def test_availability_is_never_shown_to_anyone_else() -> None: ...


def test_availability_is_deleted_once_its_week_is_over() -> None: ...
