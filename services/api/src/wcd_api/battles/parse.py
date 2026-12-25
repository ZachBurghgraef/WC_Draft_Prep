"""A battle log in, what happened out (M6). Reads either view: the Full Log gives real Sets and
exact HP, the Spectator View only what was shown. No database or network.

`wcd_api.replays.timeline` already reads each side's HP, Pokémon left and big events from the
Spectator View. Build on it here."""

from __future__ import annotations

from collections.abc import Mapping
from dataclasses import dataclass
from typing import Literal

from wcd_api.not_built import NotBuiltYet

Side = Literal["p1", "p2"]


@dataclass(frozen=True)
class BattleEvent:
    """One line that matters: a switch, a move, damage, a faint, a Tera and so on."""

    turn: int
    kind: str  # Showdown's name for it, such as "switch" or "-damage"
    side: Side | None
    species_id: str | None
    details: Mapping[str, str]


@dataclass(frozen=True)
class ParsedBattle:
    events: tuple[BattleEvent, ...]
    turns: int
    winner: Side | None


@dataclass(frozen=True)
class PokemonStats:
    side: Side
    species_id: str
    kos: int
    indirect_kos: int
    fainted: bool
    damage_dealt: int  # % of max HP
    damage_taken: int
    switches_in: int
    revealed: Mapping[str, int]  # move, item, ability or Tera type -> turn


def parse_log(log: str) -> ParsedBattle:
    raise NotBuiltYet("Replay parsing", "M6")


def pokemon_stats(battle: ParsedBattle) -> list[PokemonStats]:
    raise NotBuiltYet("Battle stats", "M6")
