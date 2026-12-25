"""A battle log in, a turn-by-turn timeline out: each side's HP, Pokémon left and big events.

Reads the Spectator View, which is all a public replay has. HP is a percentage of the whole Team,
and a Pokémon that hasn't come out yet counts as full. No network, and no idea who is being studied.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from itertools import pairwise
from typing import Literal

Side = Literal["p1", "p2"]
EventKind = Literal["faint", "tera", "mega", "hazard", "setup"]

HAZARDS = {"Stealth Rock", "Spikes", "Toxic Spikes", "Sticky Web"}
BIG_BOOST = 2  # stages in one go, such as Swords Dance


@dataclass(frozen=True)
class Event:
    at: float  # the turn, plus how far through that turn's log lines it happened
    kind: EventKind
    side: Side  # whose Pokémon it is; for a hazard, the side that set it
    label: str


@dataclass(frozen=True)
class Point:
    """How things stood after one change in HP."""

    at: float
    hp: dict[Side, float]  # % of the full Team
    left: dict[Side, int]


@dataclass(frozen=True)
class Timeline:
    players: dict[Side, str]
    teams: dict[Side, tuple[str, ...]]  # species, sorted
    turns: int
    points: tuple[Point, ...]
    events: tuple[Event, ...]
    winner: Side | None
    tied: bool
    forfeit: bool

    @property
    def finished(self) -> bool:
        return self.tied or self.winner is not None

    def at_turn(self, turn: float) -> Point:
        return [p for p in self.points if p.at <= turn][-1]


def other(side: Side) -> Side:
    return "p2" if side == "p1" else "p1"


def user_id(name: str) -> str:
    """Showdown's own rule for telling whether two names are the same user."""
    return re.sub(r"[^a-z0-9]", "", name.lower())


def read_timeline(log: str) -> Timeline:
    """Raises ValueError if the log isn't a battle between two players."""
    battle = _Battle()
    lines = [line.split("|") for line in log.split("\n")]
    for at, parts in zip(_positions(lines), lines, strict=True):
        if len(parts) > 1:
            battle.read(at, parts[1], parts[2:])
    return battle.timeline()


def _positions(lines: list[list[str]]) -> list[float]:
    starts = [0, *(i for i, p in enumerate(lines) if p[1:2] == ["turn"]), len(lines)]
    return [
        turn + step / (end - start)
        for turn, (start, end) in enumerate(pairwise(starts))
        for step in range(end - start)
    ]


def side_of(ident: str) -> Side:
    if ident.startswith("p1"):
        return "p1"
    if ident.startswith("p2"):
        return "p2"
    raise ValueError(f"Not a two-player battle: {ident!r}")


def hp_share(condition: str) -> float:
    """ "50/100 brn" is 0.5; "0 fnt" is 0."""
    found = re.match(r"([\d.]+)(?:/(\d+))?", condition)
    if not found:
        raise ValueError(f"Not an HP value: {condition!r}")
    return float(found[1]) / float(found[2] or 100)


@dataclass
class _Team:
    size: int | None = None
    preview: list[str] = field(default_factory=list)
    hp: dict[str, float] = field(default_factory=dict)  # by nickname, once seen
    species: dict[str, str] = field(default_factory=dict)

    @property
    def full_size(self) -> int:
        return self.size or len(self.preview) or 6

    def percent(self) -> float:
        unseen = self.full_size - len(self.hp)
        return 100 * (sum(self.hp.values()) + unseen) / self.full_size

    def left(self) -> int:
        return self.full_size - sum(hp == 0 for hp in self.hp.values())


class _Battle:
    def __init__(self) -> None:
        self.players: dict[Side, str] = {}
        self.teams: dict[Side, _Team] = {"p1": _Team(), "p2": _Team()}
        # Per position on the field: who came in, and their HP before that (None if unseen).
        self.came_in: dict[str, tuple[str, float | None]] = {}
        self.points: list[Point] = []
        self.events: list[Event] = []
        self.turns = 0
        self.winner_name: str | None = None
        self.tied = False
        self.forfeit = False

    def read(self, at: float, kind: str, args: list[str]) -> None:
        match kind, args:
            case "player", [side, name, *_] if name:
                self.players[side_of(side)] = name
            case "poke", [side, details, *_]:
                self.teams[side_of(side)].preview.append(details.split(",")[0])
            case "teamsize", [side, size, *_]:
                self.teams[side_of(side)].size = int(size)
            case "turn", _:
                self.turns += 1
            case (("switch" | "drag"), [ident, details, condition, *_]):
                self._switch(at, ident, details, condition)
            case "replace", [ident, details, *_]:
                self._end_illusion(at, ident, details)
            case (("-damage" | "-heal" | "-sethp"), [ident, condition, *_]):
                self._set_hp(at, ident, hp_share(condition))
            case "faint", [ident, *_]:
                self._event(at, "faint", ident)
                self._set_hp(at, ident, 0)
            case "-terastallize", [ident, type_, *_]:
                self._event(at, "tera", ident, f" → {type_}")
            case "-mega", [ident, *_]:
                self._event(at, "mega", ident)
            case (("-boost" | "-setboost"), [ident, stat, stages, *_]) if int(stages) >= BIG_BOOST:
                self._event(at, "setup", ident, f" +{stages} {stat}")
            case "-sidestart", [side, condition, *_]:
                hazard = condition.removeprefix("move: ")
                if hazard in HAZARDS:  # the log names the side it landed on
                    self.events.append(Event(at, "hazard", other(side_of(side)), hazard))
            case "win", [name, *_]:
                self.winner_name = name
            case "tie", _:
                self.tied = True
            case "-message", [text, *_] if "forfeited" in text or "lost due to" in text:
                self.forfeit = True

    def _pokemon(self, ident: str) -> tuple[_Team, str, str]:
        """ "p1a: Nick" is on p1's Team, in position "p1a"."""
        position, _, nickname = ident.partition(": ")
        return self.teams[side_of(ident)], position, nickname

    def _switch(self, at: float, ident: str, details: str, condition: str) -> None:
        team, position, nickname = self._pokemon(ident)
        self.came_in[position] = (nickname, team.hp.get(nickname))
        team.species[nickname] = details.split(",")[0]
        self._set_hp(at, ident, hp_share(condition))

    def _end_illusion(self, at: float, ident: str, details: str) -> None:
        """A Zoroark was hiding as a teammate: what happened to the teammate happened to it."""
        team, position, nickname = self._pokemon(ident)
        disguise, hp_before = self.came_in[position]
        hp = team.hp.pop(disguise)
        if hp_before is not None:
            team.hp[disguise] = hp_before
        team.species[nickname] = details.split(",")[0]
        self.came_in[position] = (nickname, team.hp.get(nickname))
        self._set_hp(at, ident, hp)

    def _set_hp(self, at: float, ident: str, hp: float) -> None:
        team, _, nickname = self._pokemon(ident)
        team.hp[nickname] = hp
        self._mark(at)

    def _mark(self, at: float) -> None:
        self.points.append(
            Point(
                at,
                {side: team.percent() for side, team in self.teams.items()},
                {side: team.left() for side, team in self.teams.items()},
            )
        )

    def _event(self, at: float, kind: EventKind, ident: str, detail: str = "") -> None:
        team, _, nickname = self._pokemon(ident)
        species = team.species.get(nickname, nickname)
        self.events.append(Event(at, kind, side_of(ident), species + detail))

    def timeline(self) -> Timeline:
        if len(self.players) != 2:
            raise ValueError("Not a two-player battle")
        sizes: dict[Side, int] = {side: team.full_size for side, team in self.teams.items()}
        winner: Side | None = None
        if self.winner_name is not None:
            won = user_id(self.winner_name)
            winner = next((s for s, name in self.players.items() if user_id(name) == won), None)
        return Timeline(
            players=self.players,
            teams={
                side: tuple(sorted(team.preview or team.species.values()))
                for side, team in self.teams.items()
            },
            turns=self.turns,
            points=(Point(0, {"p1": 100, "p2": 100}, sizes), *self.points),
            events=tuple(self.events),
            winner=winner,
            tied=self.tied,
            forfeit=self.forfeit,
        )
