"""CPU Sparring's choices (M8): which Team it brings and which move it uses. No simulator here."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from wcd_api.not_built import NotBuiltYet


@dataclass(frozen=True)
class MoveOption:
    move: str
    expected_damage: float  # % of the target's max HP


def sparring_species(roster: Mapping[str, int]) -> list[str]:
    """The six highest-Point Value Pokémon of a Roster (species id -> Point Value)."""
    raise NotBuiltYet("CPU sparring", "M8")


def choose_move(options: Sequence[MoveOption]) -> str:
    """The strongest move. The first CPU never switches."""
    raise NotBuiltYet("CPU sparring", "M8")
