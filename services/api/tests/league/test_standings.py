"""M4: Standings. Seam: played Matches in, ordered table out."""

import pytest

pytestmark = pytest.mark.todo("M4")


def test_orders_by_wins() -> None: ...


def test_breaks_ties_by_differential() -> None: ...


def test_then_by_head_to_head() -> None: ...


def test_forfeits_count_as_a_loss_and_minus_three() -> None: ...


def test_a_match_between_pools_counts_in_each_coachs_own_pool() -> None: ...
