"""A player's Battles, seen from their side: results, Teams reused, the matches worth a closer look,
and which events went with winning."""

from __future__ import annotations

import statistics
from collections.abc import Callable, Sequence
from dataclasses import dataclass
from datetime import date
from itertools import count, product
from string import ascii_uppercase
from typing import Literal

from wcd_api.replays.showdown import Replay
from wcd_api.replays.timeline import Event, EventKind, Side, Timeline, other, read_timeline, user_id

Result = Literal["W", "L", "T"]


@dataclass(frozen=True)
class PlayedBattle:
    id: str
    format: str
    played: date
    timeline: Timeline
    side: Side  # the player's

    @property
    def opponent(self) -> str:
        return self.timeline.players[other(self.side)]

    @property
    def result(self) -> Result:
        if self.timeline.tied:
            return "T"
        return "W" if self.timeline.winner == self.side else "L"

    @property
    def team(self) -> tuple[str, ...]:
        return self.timeline.teams[self.side]

    def leads(self) -> list[tuple[float, float]]:
        """The player's HP minus the opponent's, at each moment it changed."""
        return [(p.at, p.hp[self.side] - p.hp[other(self.side)]) for p in self.timeline.points]

    def lead_at(self, turn: float) -> float:
        hp = self.timeline.at_turn(turn).hp
        return hp[self.side] - hp[other(self.side)]

    def pokemon_lead_at(self, turn: float) -> int:
        left = self.timeline.at_turn(turn).left
        return left[self.side] - left[other(self.side)]

    def first(self, kind: EventKind) -> Event | None:
        return next((e for e in self.timeline.events if e.kind == kind), None)


def seen_by(player: str, replay: Replay) -> PlayedBattle:
    """Raises ValueError if the replay can't be used: unfinished, or not this player's."""
    timeline = read_timeline(replay.log)
    side = next((s for s, n in timeline.players.items() if user_id(n) == user_id(player)), None)
    if side is None:
        raise ValueError(f"{player} isn't one of the players")
    if not timeline.finished:
        raise ValueError("saved before the battle ended")
    return PlayedBattle(replay.id, replay.format, replay.played, timeline, side)


def record(battles: Sequence[PlayedBattle]) -> str:
    """ "23-12", or "23-12-1" with a tie."""
    results = [b.result for b in battles]
    ties = results.count("T")
    return f"{results.count('W')}-{results.count('L')}" + (f"-{ties}" if ties else "")


def team_letters(battles: Sequence[PlayedBattle]) -> list[str]:
    """One per battle: the same letter means the same six in the same format."""
    names = ("".join(letters) for n in count(1) for letters in product(ascii_uppercase, repeat=n))
    seen: dict[tuple[str, tuple[str, ...]], str] = {}
    letters = []
    for b in battles:
        key = (b.format, b.team)
        if key not in seen:
            seen[key] = next(names)
        letters.append(seen[key])
    return letters


def highlights(battles: Sequence[PlayedBattle]) -> dict[str, PlayedBattle]:
    """The comeback from furthest behind, the longest battle, and the closest loss that was played
    out. Leaves out any the player doesn't have."""
    picked = {}
    comebacks = [b for b in battles if b.result == "W" and min(lead for _, lead in b.leads()) < 0]
    if comebacks:
        picked["comeback"] = min(comebacks, key=lambda b: min(lead for _, lead in b.leads()))
    if battles:
        picked["longest"] = max(battles, key=lambda b: b.timeline.turns)
    losses = [b for b in battles if b.result == "L" and not b.timeline.forfeit]
    if losses:
        picked["closest-loss"] = min(losses, key=lambda b: abs(b.pokemon_lead_at(float("inf"))))
    return picked


def median_lead(battles: Sequence[PlayedBattle], turns: int, fewest: int) -> list[float]:
    """The middle HP lead at each turn from 0, stopping when fewer than `fewest` are left."""
    medians: list[float] = []
    for turn in range(turns + 1):
        still_going = [b.lead_at(turn) for b in battles if b.timeline.turns >= turn]
        if len(still_going) < max(fewest, 1):
            break
        medians.append(statistics.median(still_going))
    return medians


@dataclass(frozen=True)
class Outcome:
    event: str
    battles: int
    wins: int


def event_outcomes(battles: Sequence[PlayedBattle]) -> list[Outcome]:
    """How often the player won when each thing happened."""

    def outcome(event: str, happened: Callable[[PlayedBattle], bool]) -> Outcome:
        matching = [b for b in battles if happened(b)]
        return Outcome(event, len(matching), sum(b.result == "W" for b in matching))

    def first_by(kind: EventKind, player: bool) -> Callable[[PlayedBattle], bool]:
        return lambda b: (e := b.first(kind)) is not None and (e.side == b.side) == player

    def reached(turn: int, happened: Callable[[PlayedBattle], bool]) -> Callable[..., bool]:
        return lambda b: b.timeline.turns >= turn and happened(b)

    return [
        outcome("Scored the first KO", first_by("faint", player=False)),
        outcome("Opponent scored the first KO", first_by("faint", player=True)),
        outcome(
            "Ahead on Pokémon left at turn 20", reached(20, lambda b: b.pokemon_lead_at(20) > 0)
        ),
        outcome("Level on Pokémon at turn 20", reached(20, lambda b: b.pokemon_lead_at(20) == 0)),
        outcome("Behind on Pokémon at turn 20", reached(20, lambda b: b.pokemon_lead_at(20) < 0)),
        outcome("Ahead on HP at turn 10", reached(10, lambda b: b.lead_at(10) > 0)),
        outcome("Level or behind on HP at turn 10", reached(10, lambda b: b.lead_at(10) <= 0)),
        outcome("Set the first entry hazard", first_by("hazard", player=True)),
        outcome("Opponent set the first entry hazard", first_by("hazard", player=False)),
    ]
