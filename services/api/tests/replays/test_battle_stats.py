"""Seam: a battle log in, what each Pokémon did out."""

from wcd_api.battles.parse import PokemonStats, read_battle

START = """\
|player|p1|Ash|1|
|player|p2|Gary K.|2|
|teamsize|p1|2
|teamsize|p2|2
|poke|p1|Garchomp, F|
|poke|p1|Glimmora, M|
|poke|p2|Urshifu-*|
|poke|p2|Weavile, M|
|start
|switch|p1a: Chompy|Garchomp, F|100/100
|switch|p2a: Bear|Urshifu-Rapid-Strike, M|100/100
|turn|1
"""


def stats(log: str) -> dict[str, PokemonStats]:
    return {p.species: p for p in read_battle(START + log).pokemon}


def test_counts_kos_faints_damage_and_switches() -> None:
    seen = stats("""\
|move|p1a: Chompy|Earthquake|p2a: Bear
|-damage|p2a: Bear|40/100
|move|p2a: Bear|Close Combat|p1a: Chompy
|-damage|p1a: Chompy|70/100
|-heal|p2a: Bear|50/100|[from] item: Leftovers
|turn|2
|move|p1a: Chompy|Earthquake|p2a: Bear
|-damage|p2a: Bear|0 fnt
|faint|p2a: Bear
|switch|p2a: Weavile|Weavile, M|100/100
|turn|3
|switch|p1a: Glimmora|Glimmora, M|100/100
|switch|p1a: Chompy|Garchomp, F|70/100
""")
    chomp, bear = seen["Garchomp"], seen["Urshifu-Rapid-Strike"]
    assert (chomp.kos, chomp.indirect_kos, chomp.fainted) == (1, 0, False)
    assert (chomp.damage_dealt, chomp.damage_taken, chomp.switches_in) == (110, 30, 2)
    assert (bear.kos, bear.fainted, bear.damage_dealt, bear.damage_taken) == (0, True, 30, 110)


def test_lists_pokemon_that_never_came_in() -> None:
    seen = stats("")
    assert set(seen) == {"Garchomp", "Glimmora", "Urshifu-Rapid-Strike", "Weavile"}
    assert (seen["Weavile"].side, seen["Weavile"].switches_in) == ("p2", 0)


def test_records_the_turn_each_thing_was_first_shown() -> None:
    seen = stats("""\
|move|p1a: Chompy|Earthquake|p2a: Bear
|turn|2
|-terastallize|p1a: Chompy|Steel
|move|p1a: Chompy|Earthquake|p2a: Bear
|move|p1a: Chompy|Outrage|p2a: Bear
|-damage|p1a: Chompy|83/100|[from] item: Rocky Helmet|[of] p2a: Bear
|-item|p1a: Chompy|Choice Band|[from] move: Trick
""")
    assert seen["Garchomp"].revealed == {
        "move: Earthquake": 1,
        "tera: Steel": 2,
        "move: Outrage": 2,
    }  # the Choice Band was Tricked onto it
    assert seen["Urshifu-Rapid-Strike"].revealed == {"item: Rocky Helmet": 2}


def test_an_indirect_ko_counts_for_the_pokemon_that_caused_it() -> None:
    """Even when that Pokémon has since left the field."""
    seen = stats("""\
|move|p1a: Chompy|Stealth Rock|p2a: Bear
|-sidestart|p2: Gary K.|move: Stealth Rock
|switch|p1a: Glimmora|Glimmora, M|100/100
|turn|2
|move|p1a: Glimmora|Mortal Spin|p2a: Bear
|-damage|p2a: Bear|10/100
|-status|p2a: Bear|psn
|
|-damage|p2a: Bear|0 fnt|[from] psn
|faint|p2a: Bear
|switch|p2a: Weavile|Weavile, M|50/100
|-damage|p2a: Weavile|0 fnt|[from] Stealth Rock
|faint|p2a: Weavile
""")
    assert (seen["Glimmora"].kos, seen["Glimmora"].indirect_kos) == (0, 1)
    assert (seen["Garchomp"].kos, seen["Garchomp"].indirect_kos) == (0, 1)
    assert seen["Garchomp"].damage_dealt == 50


def test_nobody_is_credited_when_a_pokemon_knocks_itself_out() -> None:
    seen = stats("""\
|move|p2a: Bear|Wave Crash|p1a: Chompy
|-damage|p1a: Chompy|20/100
|-damage|p2a: Bear|0 fnt|[from] Recoil|[of] p1a: Chompy
|faint|p2a: Bear
""")
    assert (seen["Garchomp"].kos, seen["Garchomp"].indirect_kos) == (0, 0)


def test_the_pokemon_that_was_attacked_answers_for_toxic_debris_and_burning_bulwark() -> None:
    seen = stats("""\
|switch|p1a: Glimmora|Glimmora, M|100/100
|move|p2a: Bear|U-turn|p1a: Glimmora
|-activate|p1a: Glimmora|ability: Toxic Debris
|-sidestart|p2: Gary K.|move: Toxic Spikes
|switch|p2a: Weavile|Weavile, M|20/100
|-status|p2a: Weavile|psn
|
|-damage|p2a: Weavile|0 fnt|[from] psn
|faint|p2a: Weavile
|switch|p2a: Bear|Urshifu-Rapid-Strike, M|10/100
|turn|2
|move|p1a: Glimmora|Baneful Bunker|p1a: Glimmora
|move|p2a: Bear|Close Combat|p1a: Glimmora
|-activate|p1a: Glimmora|move: Protect
|-status|p2a: Bear|psn
|
|-damage|p2a: Bear|0 fnt|[from] psn
|faint|p2a: Bear
""")
    assert seen["Glimmora"].indirect_kos == 2


def test_a_disguised_zoroark_gets_the_credit() -> None:
    seen = {
        p.species: p
        for p in read_battle(
            START.replace("|poke|p1|Glimmora, M|", "|poke|p1|Zoroark, M|")
            + """\
|move|p1a: Chompy|Night Daze|p2a: Bear
|-damage|p2a: Bear|0 fnt
|faint|p2a: Bear
|replace|p1a: Zoro|Zoroark, M
|switch|p1a: Chompy|Garchomp, F|100/100
"""
        ).pokemon
    }
    assert (seen["Zoroark"].kos, seen["Garchomp"].kos) == (1, 0)


def test_a_wall_absorbs_the_move_it_switched_in_on() -> None:
    seen = stats("""\
|-damage|p1a: Chompy|90/100
|turn|2
|switch|p1a: Glimmora|Glimmora, M|100/100
|-damage|p1a: Glimmora|88/100|[from] Stealth Rock
|move|p2a: Bear|Close Combat|p1a: Glimmora
|-damage|p1a: Glimmora|60/100
|turn|3
|move|p2a: Bear|Close Combat|p1a: Glimmora
|-damage|p1a: Glimmora|30/100
|turn|4
|switch|p1a: Chompy|Garchomp, F|20/100
|move|p2a: Bear|Close Combat|p1a: Chompy
|-damage|p1a: Chompy|0 fnt
|faint|p1a: Chompy
|
|upkeep
|drag|p1a: Glimmora|Glimmora, M|30/100
|move|p2a: Bear|Close Combat|p1a: Glimmora
|-damage|p1a: Glimmora|10/100
""")
    assert seen["Glimmora"].absorbed == 28  # not the rocks, the next turn or after being dragged in
    assert seen["Garchomp"].absorbed == 0  # a sack isn't a wall


def absorbed_with(*lines: str, hp: int = 100) -> tuple[int, int]:
    """What Glimmora absorbed on switching in, and the part an item saved it from."""
    seen = stats(
        f"|switch|p1a: Glimmora|Glimmora, M|{hp}/100\n|move|p2a: Bear|Close Combat|p1a: Glimmora\n"
        + "\n".join(lines)
    )["Glimmora"]
    return seen.absorbed, seen.saved_by_item


def test_marks_hits_survived_only_because_of_an_item() -> None:
    sash = "|-enditem|p1a: Glimmora|Focus Sash"
    band = "|-activate|p1a: Glimmora|item: Focus Band"
    left_on_1 = "|-damage|p1a: Glimmora|1/100"
    assert absorbed_with(sash, left_on_1) == (99, 99)
    assert absorbed_with(band, left_on_1) == (99, 99)
    assert absorbed_with(left_on_1) == (99, 0)  # it lived on its own
    knocked_off = f"{sash}|[from] move: Knock Off|[of] p2a: Bear"
    assert absorbed_with("|-damage|p1a: Glimmora|60/100", knocked_off) == (40, 0)


def test_a_halving_berry_only_counts_if_the_full_hit_was_a_knockout() -> None:
    berry = (
        "|-enditem|p1a: Glimmora|Chople Berry|[eat]",
        "|-enditem|p1a: Glimmora|Chople Berry|[weaken]",
    )
    assert absorbed_with(*berry, "|-damage|p1a: Glimmora|40/100") == (60, 60)
    assert absorbed_with(*berry, "|-damage|p1a: Glimmora|70/100") == (30, 0)
    assert absorbed_with(*berry, "|-damage|p1a: Glimmora|20/100", hp=50) == (30, 30)


def test_an_item_save_covers_only_its_own_hit() -> None:
    assert absorbed_with(
        "|-enditem|p1a: Glimmora|Chople Berry|[weaken]",
        "|-damage|p1a: Glimmora|40/100",
        "|move|p2a: Bear|Aqua Jet|p1a: Glimmora",  # Instruct and the like
        "|-damage|p1a: Glimmora|10/100",
    ) == (90, 60)


def test_counts_healing_for_whoever_did_it() -> None:
    seen = stats("""\
|move|p2a: Bear|Close Combat|p1a: Chompy
|-damage|p1a: Chompy|20/100
|move|p1a: Chompy|Wish|p1a: Chompy
|turn|2
|switch|p1a: Glimmora|Glimmora, M|100/100
|move|p2a: Bear|Drain Punch|p1a: Glimmora
|-damage|p1a: Glimmora|40/100
|-damage|p2a: Bear|50/100|[from] item: Rocky Helmet|[of] p1a: Glimmora
|-heal|p2a: Bear|80/100|[from] drain|[of] p1a: Glimmora
|
|-heal|p1a: Glimmora|90/100|[from] move: Wish|[wisher] Chompy
|turn|3
|move|p1a: Glimmora|Pain Split|p2a: Bear
|-sethp|p2a: Bear|85/100|[from] move: Pain Split
|-sethp|p1a: Glimmora|85/100|[from] move: Pain Split|[silent]
|turn|4
|switch|p1a: Chompy|Garchomp, F|53/100
|turn|5
|move|p1a: Chompy|Healing Wish|p1a: Chompy
|faint|p1a: Chompy
|switch|p1a: Glimmora|Glimmora, M|85/100
|-heal|p1a: Glimmora|100/100|[from] move: Healing Wish
""")
    assert seen["Urshifu-Rapid-Strike"].healed == 30
    assert seen["Garchomp"].healed == 50 + 33 + 15  # Wish, Regenerator, Healing Wish
    assert seen["Glimmora"].healed == 0


def test_a_disguise_is_not_healing() -> None:
    log = (
        START.replace("|poke|p1|Glimmora, M|", "|poke|p1|Zoroark, M|")
        + """\
|move|p2a: Bear|Close Combat|p1a: Chompy
|-damage|p1a: Chompy|30/100
|turn|2
|switch|p1a: Chompy|Garchomp, F|100/100
|replace|p1a: Zoro|Zoroark, M
"""
    )
    assert {p.healed for p in read_battle(log).pokemon} == {0}


def test_credits_statuses_hazards_and_the_turns_they_cost() -> None:
    seen = stats("""\
|move|p1a: Chompy|Spikes|p2a: Bear
|-sidestart|p2: Gary K.|Spikes
|turn|2
|move|p1a: Chompy|Toxic|p2a: Bear
|-status|p2a: Bear|tox
|
|-damage|p2a: Bear|94/100 tox|[from] psn
|turn|3
|switch|p2a: Weavile|Weavile, M|100/100
|-damage|p2a: Weavile|88/100|[from] Spikes
|move|p1a: Chompy|Spore|p2a: Weavile
|-status|p2a: Weavile|slp|[from] move: Spore
|turn|4
|cant|p2a: Weavile|slp
|turn|5
|cant|p2a: Weavile|slp
|move|p2a: Weavile|Sleep Talk|p2a: Weavile
|turn|6
|-curestatus|p2a: Weavile|slp|[msg]
|move|p2a: Weavile|Rest|p2a: Weavile
|-status|p2a: Weavile|slp|[from] move: Rest
|turn|7
|cant|p2a: Weavile|slp
""")
    chomp = seen["Garchomp"]
    assert (chomp.statuses, chomp.status_damage, chomp.hazard_damage) == (2, 6, 12)
    assert chomp.turns_lost == 1  # not the Sleep Talk turn, or its own Rest
    assert seen["Weavile"].statuses == 0


def test_notes_how_both_sides_stood_before_a_move_raised_defenses() -> None:
    chomp = stats("""\
|move|p2a: Bear|Bulk Up|p2a: Bear
|-boost|p2a: Bear|atk|1
|-boost|p2a: Bear|def|1
|move|p1a: Chompy|Iron Defense|p1a: Chompy
|-boost|p1a: Chompy|def|2
|turn|2
|move|p2a: Bear|Knock Off|p1a: Chompy
|-damage|p1a: Chompy|60/100
|-enditem|p1a: Chompy|Leftovers|[from] move: Knock Off|[of] p2a: Bear
|-status|p2a: Bear|brn
|move|p1a: Chompy|Cosmic Power|p1a: Chompy
|-boost|p1a: Chompy|def|1
|-boost|p1a: Chompy|spd|1
""")["Garchomp"]
    first, second = chomp.defense_boosts
    assert (first.turn, first.move, first.user.boosts, first.user.hp) == (1, "Iron Defense", {}, 1)
    assert first.foe.boosts == {"atk": 1, "def": 1}
    assert (second.user.boosts, second.user.hp, second.user.item_gone) == ({"def": 2}, 0.6, True)
    assert (second.foe.species, second.foe.status) == ("Urshifu-Rapid-Strike", "brn")
