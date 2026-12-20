"""M1: League and Season setup by an Admin.
Seam: the league setup service (settings in, stored League and Season out).
"""

import pytest

pytestmark = pytest.mark.todo("M1")


def test_new_league_defaults_to_the_smogon_gen_9_draft_ruleset() -> None: ...


def test_season_stores_its_format_id_and_defaults_to_gen9_singles_6v6() -> None: ...


def test_tier_list_import_uses_the_2026_12_20_point_value_snapshot() -> None: ...


def test_species_missing_from_the_snapshot_is_undraftable_until_priced() -> None: ...


def test_admin_edits_budget_roster_size_pick_timer_and_weekly_deadline() -> None: ...


def test_invite_link_is_single_use_and_adds_the_coach_to_the_league() -> None: ...
