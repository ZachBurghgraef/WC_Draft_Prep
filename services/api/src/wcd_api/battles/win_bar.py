"""The Win Bar's estimate (M9), from the shared game state in `.scratch/player-skill/spec.md`: total
health and 1v1s won.

The state holds only what spectators may know. A real Set that hasn't been revealed is never put in
it, or a bar that moved would give it away.

1v1s need `@smogon/calc`, which is JavaScript, so the spec proposes writing the game state in
TypeScript and having Python call it. Settle that before building this.
"""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass

from wcd_api.not_built import NotBuiltYet


@dataclass(frozen=True)
class VisiblePokemon:
    species_id: str
    hp_percent: float
    status: str | None
    boosts: Mapping[str, int]
    revealed_moves: tuple[str, ...]
    likely_set: Mapping[str, object]  # from OU usage, for whatever hasn't been revealed


@dataclass(frozen=True)
class GameState:
    turn: int
    p1: tuple[VisiblePokemon, ...]
    p2: tuple[VisiblePokemon, ...]


def p1_win_chance(state: GameState) -> float:
    """From 0 to 1. The other side's is what's left."""
    raise NotBuiltYet("The win bar", "M9")
