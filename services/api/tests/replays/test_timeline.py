"""Seam: a public replay's log in, a turn-by-turn timeline out."""

import pytest

from wcd_api.replays.timeline import Event, read_timeline

START = """\
|player|p1|Ash|1|
|player|p2|Gary K.|2|
|teamsize|p1|2
|teamsize|p2|2
|poke|p1|Zoroark, M|
|poke|p1|Garchomp, F|
|poke|p2|Blissey, F|
|poke|p2|Weavile, M|
|start
|switch|p1a: Chompy|Garchomp, F|100/100
|switch|p2a: Blissey|Blissey, F|100/100
|turn|1
"""


def test_follows_hp_and_pokemon_left() -> None:
    timeline = read_timeline(
        START
        + """\
|-damage|p2a: Blissey|50/100 brn
|-heal|p2a: Blissey|60/100 brn|[from] item: Leftovers
|turn|2
|-damage|p2a: Blissey|0 fnt
|faint|p2a: Blissey
|win|Ash"""
    )
    assert timeline.turns == 2
    # Two Pokémon each, so one at 60% is 80% of the Team. The unseen Weavile counts as full.
    assert timeline.at_turn(1).hp == {"p1": 100, "p2": 100}
    assert timeline.at_turn(2).hp == {"p1": 100, "p2": 80}
    assert timeline.at_turn(99).hp == {"p1": 100, "p2": 50}
    assert timeline.at_turn(99).left == {"p1": 2, "p2": 1}
    assert timeline.teams["p1"] == ("Garchomp", "Zoroark")
    assert timeline.winner == "p1"
    assert not timeline.forfeit


def test_names_each_event_and_whose_it_was() -> None:
    timeline = read_timeline(
        START
        + """\
|-sidestart|p2: Gary K.|move: Stealth Rock
|-sidestart|p2: Gary K.|Reflect
|-boost|p1a: Chompy|atk|2
|-boost|p1a: Chompy|spe|1
|-setboost|p1a: Chompy|atk|6|[from] move: Belly Drum
|-terastallize|p1a: Chompy|Steel
|faint|p2a: Blissey"""
    )
    assert [(e.kind, e.side, e.label) for e in timeline.events] == [
        ("hazard", "p1", "Stealth Rock"),  # it landed on p2, so p1 set it
        ("setup", "p1", "Garchomp +2 atk"),
        ("setup", "p1", "Garchomp +6 atk"),
        ("tera", "p1", "Garchomp → Steel"),
        ("faint", "p2", "Blissey"),
    ]
    ats = [e.at for e in timeline.events]
    assert ats == sorted(ats)
    assert all(1 < at < 2 for at in ats)


def test_damage_to_a_disguised_zoroark_is_not_the_teammates() -> None:
    timeline = read_timeline(
        START
        + """\
|-damage|p1a: Chompy|70/100
|switch|p1a: Chompy|Garchomp, F|100/100
|-damage|p1a: Chompy|40/100
|replace|p1a: Zoro|Zoroark, M
|-end|p1a: Zoro|Illusion
|faint|p1a: Zoro"""
    )
    # Chompy is back at 70% where it really is, and Zoroark has the damage, then faints.
    assert timeline.points[-2].hp["p1"] == pytest.approx((70 + 40) / 2)
    assert timeline.points[-1].hp["p1"] == pytest.approx(70 / 2)
    assert timeline.points[-1].left["p1"] == 1
    assert timeline.events[-1] == Event(timeline.events[-1].at, "faint", "p1", "Zoroark")


def test_a_forfeit_comes_from_showdown_not_from_chat() -> None:
    chat = read_timeline(START + "|c|☆Ash|you should forfeit\n|win|Ash")
    assert not chat.forfeit
    real = read_timeline(START + "|-message|Gary K. forfeited.\n|win|Ash")
    assert real.forfeit
    assert real.winner == "p1"


def test_ties_and_unfinished_battles() -> None:
    tie = read_timeline(START + "|tie")
    assert tie.finished
    assert tie.winner is None
    assert not read_timeline(START).finished


def test_refuses_a_log_that_is_not_a_two_player_battle() -> None:
    with pytest.raises(ValueError, match="two-player"):
        read_timeline("|player|p1|Ash|1|\n|player|p3|Misty|2|")
