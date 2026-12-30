"""A battle log in, what each Pokémon did out. Reads the Spectator View, so a Battle on our server
and a public replay give the same stats. No database or network.

The score comes from `wcd_api.replays.timeline`. This module adds who caused what.

A KO is credited to the opposing Pokémon that caused it. It is direct when a move's own damage did
it, and indirect when something left behind did: poison, a burn, entry hazards, weather, a trap,
Rocky Helmet and the like. Nobody is credited when a Pokémon knocks itself
out, or its own side does.

Statuses, and the damage from them and from hazards, go to whoever caused them in the same way,
whether a status move, an attack or an ability did it.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Literal

from wcd_api.replays.timeline import (
    HAZARDS,
    Side,
    Timeline,
    hp_share,
    other,
    read_timeline,
    side_of,
)

POISON = {"psn", "tox"}
# What the log calls damage a Pokémon does to itself. It can name the opponent all the same.
LEFT_ON_TARGET = {*POISON, "brn", "Leech Seed", "Curse"}  # damage every turn from status moves
SKIPS_TURNS = {"par", "slp", "frz"}
# Healing for whoever comes in next. The log doesn't say who used the move.
HEALS_NEXT = {"Healing Wish", "Lunar Dance"}
# These leave a Pokémon standing when a hit would have knocked it out.
SURVIVAL_ITEMS = {"Focus Sash", "Focus Band"}
SELF_INFLICTED = {"recoil", "item: Life Orb", "item: Black Sludge", "item: Sticky Barb"}


@dataclass(frozen=True)
class Condition:
    """How a Pokémon stood at one moment."""

    species: str
    hp: float  # from 0 to 1
    boosts: dict[str, int]  # stages, by stat
    status: str | None  # as the log writes it: "brn"
    tera: str | None
    item_gone: bool  # knocked off, used up or swapped


@dataclass(frozen=True)
class DefenseBoost:
    """A move raised its user's Defense or Special Defense. Both sides are as they were before it,
    so the site can work out whether it changed their 1v1."""

    turn: int
    move: str
    user: Condition
    foe: Condition


@dataclass(frozen=True)
class PokemonStats:
    side: Side
    species: str  # as Showdown names it: "Rotom-Wash", or "Urshifu-*" if it never came in
    kos: int
    indirect_kos: int  # not in `kos`
    fainted: bool
    damage_dealt: int  # % of max HP, direct and indirect
    damage_taken: int
    switches_in: int  # times it came in, the lead included
    # % of max HP it lost to the opponent's move on the turn it switched in. A hit that knocked it
    # out isn't absorbed, and nothing is on a turn it was dragged in.
    absorbed: int
    # The part of `absorbed` from hits it only survived because of an item: Focus Sash, Focus Band,
    # or a berry that halves a hit.
    saved_by_item: int
    healed: int  # % of max HP, its own and what its Wish or Healing Wish gave a teammate
    statuses: int  # times it gave an opponent a status
    status_damage: int  # % of max HP, from its poison, burns, Leech Seed and Curse
    hazard_damage: int
    turns_lost: int  # that opponents skipped to its paralysis, sleep or freeze
    # "move: Knock Off", "item: Leftovers", "ability: Levitate" or "tera: Fire" -> the turn the
    # battle first showed it.
    revealed: dict[str, int]
    defense_boosts: tuple[DefenseBoost, ...] = ()


@dataclass(frozen=True)
class ParsedBattle:
    timeline: Timeline
    pokemon: tuple[PokemonStats, ...]  # everyone brought, whether or not they came in

    @property
    def winner(self) -> Side | None:
        return self.timeline.winner

    @property
    def margin(self) -> int:
        """The winner's Pokémon left. After a player gives up, their Pokémon still standing count
        as knocked out, so a win never counts as less than it would have been played out."""
        if self.winner is None:
            raise ValueError("Nobody won")
        return self.timeline.points[-1].left[self.winner]


def read_battle(log: str) -> ParsedBattle:
    """Raises ValueError if the log isn't a battle between two players."""
    timeline = read_timeline(log)  # first: it refuses what isn't a two-player battle
    reader = _Reader()
    for line in log.split("\n"):
        parts = line.split("|")
        if len(parts) > 1:
            reader.read(parts[1], parts[2:])
    return ParsedBattle(timeline, reader.stats())


@dataclass(eq=False)
class _Stint:
    """One Pokémon's time on the field, from coming in to leaving. A disguised Zoroark's is moved
    to it when the disguise drops, with everything it did."""

    side: Side
    nickname: str
    species: str
    kos: int = 0
    indirect_kos: int = 0
    fainted: bool = False
    dealt: float = 0
    taken: float = 0
    switching: bool = False  # in for a teammate this turn
    absorbed: float = 0
    saved_by_item: float = 0
    healed: float = 0
    healed_away: float = 0  # the part of `healed` it came back with, such as from Regenerator
    statuses: int = 0
    status_damage: float = 0
    hazard_damage: float = 0
    turns_lost: int = 0
    revealed: dict[str, int] = field(default_factory=dict)
    boosts: dict[str, int] = field(default_factory=dict)
    defense_boosts: list[DefenseBoost] = field(default_factory=list)


@dataclass
class _Known:
    """What outlasts a stint, by nickname."""

    hp: float = 1
    status_from: _Stint | None = None
    status: str | None = None
    tera: str | None = None
    item_gone: bool = False


def _named(effect: str) -> str:
    """ "move: Infestation" and "Infestation" are the same thing."""
    return effect.removeprefix("move: ")


class _Reader:
    def __init__(self) -> None:
        self.preview: list[tuple[Side, str]] = []
        self.stints: list[_Stint] = []
        self.active: dict[str, _Stint] = {}  # by position, such as "p1a"
        self.known: dict[tuple[Side, str], _Known] = {}
        self.turn = 0
        self.mover: _Stint | None = None  # whose move is being carried out
        self.move = ""
        self.boosted = False  # whether that move has raised one of its user's defenses yet
        # Whose item is softening the hit about to land, and whether it halves it or leaves 1 HP.
        self.softened: tuple[_Stint, Literal["halved", "held on"]] | None = None
        self.reacted: _Stint | None = None  # who last blocked or answered that move
        self.effects: dict[tuple[_Stint, str], _Stint] = {}  # on one Pokémon -> who caused it
        self.hazards: dict[tuple[Side, str], _Stint] = {}  # on one side -> who set it
        self.weather: _Stint | None = None
        self.delayed: dict[tuple[Side, str], _Stint] = {}  # Future Sight, by the side it will hit
        self.heals_next: dict[tuple[Side, str], _Stint] = {}  # Healing Wish, by its side
        self.slept: tuple[_Stint, _Stint] | None = None  # who just skipped a turn asleep, and why

    def read(self, kind: str, args: list[str]) -> None:
        plain = [a for a in args if not a.startswith("[")]
        tags = dict(re.findall(r"^\[(\w+)\] ?(.*)$", "\n".join(args), re.MULTILINE))
        source = self._at(tags["of"]) if "of" in tags else None
        cause = tags.get("from", "")
        match kind, plain:
            case "poke", [side, details, *_]:
                self.preview.append((side_of(side), details.split(",")[0]))
            case "turn", [number, *_]:
                self.turn = int(number)
                self.mover = None
                for stint in self.active.values():
                    stint.switching = False
            case (("" | "upkeep"), _):
                self.mover = None
            case (("switch" | "drag"), [ident, details, condition, *_]):
                before = self._at(ident)
                self._switch(ident, details, condition)
                if before and _named(cause) == "Baton Pass":
                    self.active[ident.partition(":")[0]].boosts = dict(before.boosts)
                self.active[ident.partition(":")[0]].switching = kind == "switch"
            case "replace", [ident, details, *_]:
                self._unmask(ident, details)
            case "move", [ident, move, *_]:
                self.mover, self.reacted = self._at(ident), None
                self.move, self.boosted, self.softened = move, False, None
                if self.mover and move in HEALS_NEXT:
                    self.heals_next[self.mover.side, move] = self.mover
                if self.slept and self.slept[0] is self.mover:  # Sleep Talk: it moved after all
                    self.slept[1].turns_lost -= 1
                self.slept = None
                # Dancer, Sleep Talk and the like use a move the Pokémon may not have itself.
                if self.mover and (not cause or cause == "lockedmove"):
                    self._reveal(self.mover, f"move: {move}")
            case "-damage", [ident, condition, *_]:
                self._damage(ident, condition, cause, source)
            case (("-heal" | "-sethp"), [ident, condition, *_]):
                self._heal(kind, ident, condition, cause, tags.get("wisher"))
            case "cant", [ident, reason, *_]:
                self._skip_turn(ident, reason)
            case "faint", [ident, *_]:
                self._faint(ident)
            case "-status", [ident, *_]:
                by = source or (None if cause.startswith("item:") else self.mover)
                if by and by is self._at(ident):  # Baneful Bunker and the like poison the attacker
                    by = self.reacted
                if by is None and not cause:  # it came in on Toxic Spikes
                    by = self.hazards.get((side_of(ident), "Toxic Spikes"))
                self._know(ident).status_from = by
                self._know(ident).status = plain[1] if len(plain) > 1 else None
                if by and by.side != side_of(ident):
                    by.statuses += 1
            case (("-start" | "-activate"), [ident, effect, *_]) if ident:
                if kind == "-activate":
                    self.reacted = self._at(ident)
                self._effect(ident, _named(effect), source)
            case "-end", [ident, effect, *_] if (side_of(ident), _named(effect)) in self.delayed:
                self.mover = self.delayed.pop((side_of(ident), _named(effect)))
            case "-sidestart", [side, condition, *_]:
                setter = source or self.mover
                if setter and setter.side == side_of(side):  # Toxic Debris answers the attacker
                    setter = self.reacted
                if _named(condition) in HAZARDS and setter:
                    self.hazards[side_of(side), _named(condition)] = setter
            case "-swapsideconditions", _:
                if self.mover:  # Court Change: whoever moved them answers for them now
                    self.hazards = {(other(s), h): self.mover for s, h in self.hazards}
            case "-weather", [_, *_] if "upkeep" not in tags and "[upkeep]" not in args:
                self.weather = source or self.mover
            case "-curestatus", [ident, *_]:
                self._know(ident).status = None
            case "-cureteam", [ident, *_]:
                for (side, _), known in self.known.items():
                    if side == side_of(ident):
                        known.status = None
            case (("-item" | "-enditem"), [ident, *_]):
                # An item shown on entry or by Frisk is still the one it brought.
                if kind == "-enditem" or "move: " in cause:
                    self._know(ident).item_gone = True
            case "-terastallize", [ident, type_, *_]:
                self._know(ident).tera = type_
                self._reveal(self._at(ident), f"tera: {type_}")
            case _ if "boost" in kind:
                self._boost(kind, plain, cause)
            case _:
                pass  # most lines say nothing the stats need
        self._soften(kind, plain, cause, "[weaken]" in args)
        self._reveal_item_or_ability(kind, plain, cause, source)

    # --- Who's who ------------------------------------------------------------------------------

    def _at(self, ident: str) -> _Stint | None:
        return self.active.get(ident.partition(":")[0])

    def _know(self, ident: str) -> _Known:
        return self.known.setdefault((side_of(ident), ident.partition(": ")[2]), _Known())

    def _switch(self, ident: str, details: str, condition: str) -> None:
        position, _, nickname = ident.partition(": ")
        side, species = side_of(ident), details.split(",")[0]
        # The first name counts: Palafin comes back as Palafin-Hero.
        first = next((s for s in self.stints if (s.side, s.nickname) == (side, nickname)), None)
        stint = _Stint(side, nickname, first.species if first else species)
        self.stints.append(stint)
        self.active[position] = stint
        known, hp = self._know(ident), hp_share(condition)
        stint.healed = stint.healed_away = max(hp - known.hp, 0)
        known.hp = hp
        self.mover = None  # what happens next is from hazards, not from the move that brought it in

    def _unmask(self, ident: str, details: str) -> None:
        """The Pokémon here was a disguised Zoroark all along."""
        stint = self._at(ident)
        if stint is None:
            return
        stint.healed -= stint.healed_away  # that was the difference between two Pokémon's HP
        stint.healed_away = 0
        disguise = self.known.pop((stint.side, stint.nickname), _Known())
        stint.nickname, stint.species = ident.partition(": ")[2], details.split(",")[0]
        self.known[stint.side, stint.nickname] = disguise

    # --- What happened --------------------------------------------------------------------------

    def _effect(self, ident: str, effect: str, source: _Stint | None) -> None:
        target, by = self._at(ident), source or self.mover
        if target is None or by is None:
            return
        if effect in ("Future Sight", "Doom Desire"):
            self.delayed[other(target.side), effect] = target  # the log names its user here
        elif effect == "Destiny Bond":
            if self.mover and self.mover.side != target.side:
                self.effects[self.mover, "fatal"] = target
        elif effect.startswith("perish"):
            if by is not target:
                self.effects.setdefault((target, "fatal"), by)
        else:
            self.effects[target, effect] = by

    def _cause(self, target: _Stint, cause: str, source: _Stint | None) -> _Stint | None:
        """Who is behind damage that isn't a move's own."""
        name = _named(cause)
        if name.lower() in SELF_INFLICTED or name in SELF_INFLICTED:
            return None
        if source:
            return source
        if name in POISON or name == "brn":
            return self.known[target.side, target.nickname].status_from
        if (target, name) in self.effects:
            return self.effects[target, name]
        if (target.side, name) in self.hazards:
            return self.hazards[target.side, name]
        return self.weather if name in ("Sandstorm", "Hail") else None

    def _soften(self, kind: str, args: list[str], cause: str, halves: bool) -> None:
        """The log shows an item helping its holder survive just before the damage."""
        if kind not in ("-enditem", "-activate") or len(args) < 2 or cause:
            return
        holder = self._at(args[0])
        if holder and halves:
            self.softened = (holder, "halved")
        elif holder and args[1].removeprefix("item: ") in SURVIVAL_ITEMS:
            self.softened = (holder, "held on")

    def _damage(self, ident: str, condition: str, cause: str, source: _Stint | None) -> None:
        target, known = self._at(ident), self._know(ident)
        hp, before = hp_share(condition), known.hp
        known.hp = hp
        if target is None:
            return
        lost = max(before - hp, 0)
        target.taken += lost
        by = self._cause(target, cause, source) if cause else self.mover
        if by is None or by.side == target.side:
            return
        by.dealt += lost
        if not cause and target.switching and hp > 0:
            target.absorbed += lost
            holder, how = self.softened or (None, None)
            if holder is target and (how == "held on" or 2 * lost >= before):
                target.saved_by_item += lost
        elif _named(cause) in LEFT_ON_TARGET:
            by.status_damage += lost
        elif _named(cause) in HAZARDS:
            by.hazard_damage += lost
        if hp == 0:
            if cause:
                by.indirect_kos += 1
            else:
                by.kos += 1

    def _heal(self, kind: str, ident: str, condition: str, cause: str, wisher: str | None) -> None:
        target, known, hp = self._at(ident), self._know(ident), hp_share(condition)
        gained, known.hp = max(hp - known.hp, 0), hp
        by = target
        if wisher:
            theirs = (side_of(ident), wisher)
            by = next((s for s in reversed(self.stints) if (s.side, s.nickname) == theirs), None)
        elif _named(cause) in HEALS_NEXT:
            by = self.heals_next.get((side_of(ident), _named(cause)))
        elif self.mover and self.mover is not target and (kind == "-sethp" or not cause):
            by = None  # the opponent's Pain Split or Heal Pulse did it
        if by:
            by.healed += gained

    def _boost(self, kind: str, args: list[str], cause: str) -> None:
        if kind == "-clearallboost":  # Haze
            for one in self.active.values():
                one.boosts.clear()
            return
        stint = self._at(args[0]) if args else None
        if stint is None:
            return
        boosts = stint.boosts
        match kind, args[1:]:
            case (("-boost" | "-unboost"), [stat, stages, *_]):
                if kind == "-boost" and stat in ("def", "spd") and stint is self.mover:
                    self._raise_defense(stint, cause)
                change = int(stages) if kind == "-boost" else -int(stages)
                boosts[stat] = max(-6, min(6, boosts.get(stat, 0) + change))
            case "-setboost", [stat, stages, *_]:
                boosts[stat] = int(stages)
            case "-invertboost", _:
                stint.boosts = {stat: -n for stat, n in boosts.items()}
            case "-clearboost", _:
                boosts.clear()
            case "-clearnegativeboost", _:
                stint.boosts = {stat: n for stat, n in boosts.items() if n > 0}
            case "-clearpositiveboost", _:
                stint.boosts = {stat: n for stat, n in boosts.items() if n < 0}
            case "-copyboost", [ident, *_] if from_ := self._at(ident):  # Psych Up
                stint.boosts = dict(from_.boosts)
            case "-swapboost", [ident, *which] if with_ := self._at(ident):
                stats = which[0].split(", ") if which and which[0] else {*boosts, *with_.boosts}
                for stat in stats:
                    boosts[stat], with_.boosts[stat] = (
                        with_.boosts.get(stat, 0),
                        boosts.get(stat, 0),
                    )
            case _:
                pass

    def _raise_defense(self, user: _Stint, cause: str) -> None:
        foe = next((s for s in self.active.values() if s.side != user.side), None)
        if cause or self.boosted or foe is None:
            return
        self.boosted = True  # Cosmic Power raises both, one line each
        now = self._condition(user), self._condition(foe)
        if all(c.hp > 0 for c in now):
            user.defense_boosts.append(DefenseBoost(self.turn, self.move, *now))

    def _condition(self, stint: _Stint) -> Condition:
        known = self.known[stint.side, stint.nickname]
        boosts = {stat: n for stat, n in stint.boosts.items() if n}
        return Condition(stint.species, known.hp, boosts, known.status, known.tera, known.item_gone)

    def _skip_turn(self, ident: str, reason: str) -> None:
        target, by = self._at(ident), self._know(ident).status_from
        if target and by and reason in SKIPS_TURNS and by.side != target.side:
            by.turns_lost += 1
            if reason == "slp":
                self.slept = (target, by)

    def _faint(self, ident: str) -> None:
        target, known = self._at(ident), self._know(ident)
        if target is None:
            return
        target.fainted = True
        if known.hp > 0:  # no damage did it: Destiny Bond, Perish Song, or its own Explosion
            by = self.effects.get((target, "fatal"))
            if by and by.side != target.side:
                by.indirect_kos += 1
            known.hp = 0

    # --- What it showed -------------------------------------------------------------------------

    def _reveal(self, stint: _Stint | None, what: str) -> None:
        if stint:
            stint.revealed.setdefault(what, self.turn)

    def _reveal_item_or_ability(
        self, kind: str, args: list[str], cause: str, source: _Stint | None
    ) -> None:
        """The item is the one it brought: anything a move like Trick gave it isn't."""
        if not args or not re.match(r"p[12][a-c]?: ", args[0]):
            return
        owner = self._at(args[0])
        if kind in ("-item", "-enditem") and len(args) > 1:
            if "move: " not in cause or kind == "-enditem":
                self._reveal_item(owner, args[1])
            elif owner:
                self._reveal_item(owner, "")  # whatever it had before stays unknown
        elif kind == "-ability" and len(args) > 1 and not cause:
            self._reveal(owner, f"ability: {args[1]}")
        elif kind == "-activate" and len(args) > 1 and args[1].startswith("ability: "):
            self._reveal(owner, args[1])
        holder = source or owner
        if cause.startswith("item: "):
            self._reveal_item(holder, cause.removeprefix("item: "))
        elif cause.startswith("ability: "):
            self._reveal(holder, cause)

    def _reveal_item(self, stint: _Stint | None, item: str) -> None:
        """Only the first one, over every time it came in."""
        if stint is None:
            return
        same = [s for s in self.stints if (s.side, s.nickname) == (stint.side, stint.nickname)]
        if not any(k.startswith("item: ") for s in same for k in s.revealed):
            self._reveal(stint, f"item: {item}")

    # --- Adding it up ---------------------------------------------------------------------------

    def stats(self) -> tuple[PokemonStats, ...]:
        by_pokemon: dict[tuple[Side, str], list[_Stint]] = {}
        for stint in self.stints:
            by_pokemon.setdefault((stint.side, stint.nickname), []).append(stint)
        brought = list(self.preview)
        played = []
        for (side, _), stints in by_pokemon.items():
            species = stints[0].species
            seen = next((p for p in brought if p[0] == side and _previews(p[1], species)), None)
            if seen:
                brought.remove(seen)
            revealed: dict[str, int] = {}
            for s in stints:
                for what, turn in s.revealed.items():
                    if what != "item: ":
                        revealed.setdefault(what, turn)
            played.append(
                PokemonStats(
                    side=side,
                    species=species,
                    kos=sum(s.kos for s in stints),
                    indirect_kos=sum(s.indirect_kos for s in stints),
                    fainted=any(s.fainted for s in stints),
                    damage_dealt=round(100 * sum(s.dealt for s in stints)),
                    damage_taken=round(100 * sum(s.taken for s in stints)),
                    switches_in=len(stints),
                    absorbed=round(100 * sum(s.absorbed for s in stints)),
                    saved_by_item=round(100 * sum(s.saved_by_item for s in stints)),
                    healed=round(100 * sum(s.healed for s in stints)),
                    statuses=sum(s.statuses for s in stints),
                    status_damage=round(100 * sum(s.status_damage for s in stints)),
                    hazard_damage=round(100 * sum(s.hazard_damage for s in stints)),
                    turns_lost=sum(s.turns_lost for s in stints),
                    revealed=revealed,
                    defense_boosts=tuple(b for s in stints for b in s.defense_boosts),
                )
            )
        stayed = [
            PokemonStats(side, species, 0, 0, False, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, {})
            for side, species in brought
        ]
        return tuple(sorted([*played, *stayed], key=lambda p: p.side))


def _previews(shown: str, species: str) -> bool:
    """Team Preview hides some formes: "Urshifu-*"."""
    return shown == species or (shown.endswith("-*") and species.startswith(shown[:-2]))
