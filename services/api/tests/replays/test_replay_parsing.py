"""Seam: a battle log in, who won and by how much out."""

import pytest

from wcd_api.battles.parse import read_battle

START = """\
|player|p1|Ash|1|
|player|p2|Gary K.|2|
|teamsize|p1|2
|teamsize|p2|2
|poke|p1|Garchomp, F|
|poke|p1|Glimmora, M|
|poke|p2|Blissey, F|
|poke|p2|Weavile, M|
|start
|switch|p1a: Chompy|Garchomp, F|100/100
|switch|p2a: Blissey|Blissey, F|100/100
|turn|1
"""


def test_the_margin_is_the_winners_pokemon_left() -> None:
    battle = read_battle(START + "|faint|p2a: Blissey\n|faint|p1a: Chompy\n|win|Ash")
    assert (battle.winner, battle.margin) == ("p1", 1)


def test_giving_up_loses_by_the_winners_pokemon_left() -> None:
    battle = read_battle(START + "|-message|Ash forfeited.\n|win|Gary K.")
    assert (battle.winner, battle.margin) == ("p2", 2)


def test_a_tie_has_no_winner() -> None:
    battle = read_battle(START + "|tie")
    assert battle.winner is None
    with pytest.raises(ValueError, match="Nobody won"):
        _ = battle.margin


def test_refuses_what_is_not_a_battle() -> None:
    with pytest.raises(ValueError, match="battle"):
        read_battle("hello")
