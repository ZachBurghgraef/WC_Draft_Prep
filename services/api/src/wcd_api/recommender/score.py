"""The recommender's score (M7, `.scratch/recommender/spec.md`): a weighted sum of metrics that each
read the graph of Pokémon relationships. No database or network.

Standing question, to raise whenever this is touched: should player skill be accounted for, and how?
A good Coach drafts well and also wins, so a score can look right because it tracks the Coach. That
is why `PastRoster` carries a skill rating, and `backtest` reports results with and without it.
"""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from dataclasses import dataclass
from datetime import date
from typing import Literal, Protocol

from wcd_api.not_built import NotBuiltYet


@dataclass(frozen=True)
class Edge:
    """One relationship between two Pokémon (ADR 0009). `covers` and `resists` come from the type
    chart. The other two are observed, so they name their source and the day it was read."""

    kind: Literal["covers", "resists", "draftedTogether", "usedTogether"]
    from_id: str
    to_id: str
    weight: float = 1.0
    source: str | None = None
    snapshot: date | None = None


@dataclass(frozen=True)
class DraftState:
    """What a Coach's next Pick depends on. Knows nothing about who the Coach is."""

    roster: tuple[str, ...]
    roster_size: int
    points_left: int
    available: Mapping[str, int]  # species id -> Point Value, for undrafted Pokémon


class Metric(Protocol):
    """One term of the score, such as offensive coverage or defensive Synergy."""

    name: str

    def __call__(self, edges: Sequence[Edge], state: DraftState, candidate: str) -> float: ...


@dataclass(frozen=True)
class Recommendation:
    species_id: str
    score: float
    parts: Mapping[str, float]  # metric name -> its share of the score
    reason: str


def recommend(
    edges: Sequence[Edge], state: DraftState, metrics: Sequence[Metric]
) -> Recommendation | None:
    """The Recommended Pick, or None if nothing is affordable. Never one that leaves fewer points
    than Picks still to make."""
    raise NotBuiltYet("The recommender", "M7")


@dataclass(frozen=True)
class PastRoster:
    """One finished Roster from a past draft league."""

    season: str
    species_ids: tuple[str, ...]
    finish: int  # 1 is first
    coach_skill: float | None  # such as a ladder rating; None if unknown. Never a name.


@dataclass(frozen=True)
class BacktestResult:
    rank_correlation: float
    rank_correlation_given_skill: float | None  # None if too few Rosters have a rating
    rosters: int


def backtest(
    edges: Sequence[Edge], metrics: Sequence[Metric], held_out: Sequence[PastRoster]
) -> BacktestResult:
    """Do Rosters that score higher finish higher, in Seasons the weights weren't tuned on?"""
    raise NotBuiltYet("The recommender's back-test", "M7")
