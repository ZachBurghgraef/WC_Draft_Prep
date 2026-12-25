"""M3: Recorded battles reported by the Battle Server. Seam: the results endpoint."""

import pytest

pytestmark = pytest.mark.todo("M3")


def test_stores_full_log_input_log_and_spectator_view() -> None: ...


def test_records_the_result_on_the_match() -> None: ...


def test_rejects_a_report_for_a_battle_that_is_not_a_league_match() -> None: ...


def test_logs_are_saved_without_showdown_names_or_chat() -> None: ...


def test_the_full_log_is_refused_until_the_match_is_over() -> None: ...


def test_a_practice_battle_between_this_weeks_opponents_is_not_saved_or_counted() -> None: ...
