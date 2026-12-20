"""M2: Live snake draft. Seam: the draft engine. Feed it a league setup and a sequence
of picks and timeouts; assert order, Skipped and Catch-up Picks, legality, budgets
and final Rosters. Pure logic, no UI.
"""

import pytest

pytestmark = pytest.mark.todo("M2")


def test_snake_order_reverses_every_round() -> None: ...


def test_pick_over_budget_is_rejected() -> None: ...


def test_banned_or_already_drafted_species_is_rejected() -> None: ...


def test_timer_expiry_records_a_skipped_pick_and_moves_on() -> None: ...


def test_skipped_coach_owes_a_catch_up_pick_on_their_next_turn() -> None: ...


def test_owed_catch_up_picks_stack() -> None: ...


def test_admin_can_pause_and_undo_the_last_pick() -> None: ...


def test_draft_ends_when_every_roster_is_full() -> None: ...


def test_tera_captains_are_chosen_after_the_draft_within_the_25_point_cap() -> None: ...
