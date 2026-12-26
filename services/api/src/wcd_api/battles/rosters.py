"""Matching the Pokémon in a Battle to a Coach's Roster, and what the Battle Server checks before a
Match. No clock, database or network."""

from __future__ import annotations

from collections.abc import Collection, Sequence
from dataclasses import dataclass

from wcd_api.season.format import FormatData, species_key


@dataclass(frozen=True)
class TeamMember:
    species: str  # as Showdown names it, such as "Gastrodon-East"
    ability: str = ""
    item: str = ""
    moves: Sequence[str] = ()


def held_as(
    species: str, held: Collection[str], listed: Collection[str], format_: FormatData
) -> str | None:
    """Which Pokémon of a Roster this is, by species id. Gastrodon-East is Gastrodon, and
    Palafin-Hero is Palafin, because the Tier List doesn't list them by themselves. Rotom-Wash is
    listed, so it is never Rotom."""
    numbers = format_.dex_number
    if species.endswith("-*"):  # Team Preview hides which forme it is
        number = numbers.get(species_key(species))
        return next((h for h in held if number and numbers.get(h) == number), None)
    number = numbers.get(species_key(species))
    name = species
    while True:
        key = species_key(name)
        if number is not None and numbers.get(key, number) != number:
            return None  # Porygon-Z isn't a Porygon
        if key in held:
            return key
        name, hyphen, _ = name.rpartition("-")
        if key in listed or not hyphen:
            return None


def team_problems(
    team: Sequence[TeamMember],
    roster: Collection[str],
    bans: Sequence[str],
    listed: Collection[str],
    format_: FormatData,
) -> list[str]:
    """Why this Team can't play a Match. Empty if it can. `bans` are the League's own, by name:
    moves, Abilities or items."""
    banned = {species_key(b): b for b in bans}
    problems = []
    for p in team:
        if held_as(p.species, roster, listed, format_) is None:
            problems.append(f"{p.species} isn't on your roster.")
        for thing in (p.ability, p.item, *p.moves):
            if species_key(thing) in banned:
                problems.append(
                    f"{p.species}: {banned[species_key(thing)]} is banned in this league."
                )
    return problems
