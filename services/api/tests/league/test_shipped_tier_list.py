"""The default Tier List against Showdown's real data. `scripts/verify.sh dex-export` runs it."""

from __future__ import annotations

import pytest

from wcd_api.kg.build import DEFAULT_DEX_PATH
from wcd_api.season.format import shipped_format, species_key

pytestmark = pytest.mark.skipif(
    not DEFAULT_DEX_PATH.exists(), reason="needs `npm run export-dex` in apps/web"
)


def test_every_listed_pokemon_is_in_the_format() -> None:
    format_ = shipped_format()
    listed = format_.default_tier_list
    assert listed.points
    assert {*listed.points, *listed.banned} <= set(format_.species)


def test_prices_fit_the_draft_and_no_banned_pokemon_has_one() -> None:
    listed = shipped_format().default_tier_list
    assert all(1 <= points <= 20 for points in listed.points.values())
    assert not listed.banned & set(listed.points)


def test_captain_prices_fit_the_draft_and_some_pokemon_have_none() -> None:
    listed = shipped_format().default_tier_list
    assert set(listed.tera_points) < set(listed.points)
    assert all(1 <= points <= 28 for points in listed.tera_points.values())
    assert (listed.points["kingambit"], listed.tera_points["kingambit"]) == (9, 13)
    assert "garchomp" not in listed.tera_points


def test_every_name_leads_back_to_its_pokemon() -> None:
    """So a pasted list matches, accents included (Flabébé)."""
    assert all(species_key(name) == key for key, name in shipped_format().species.items())
