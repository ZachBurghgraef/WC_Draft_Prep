"""The rules of a live Snake Draft, with no clock, database or network (core spec, "Draft engine").

A **Draft** is its rules plus the list of things that happened: **Picks** and **Skipped Picks**.
Everything else (whose turn it is, what they owe, every **Roster**) is worked out from that list,
so undoing something is dropping the last entry.

One number drives the order. By the end of a Coach's turn in round r their Roster should hold r
Pokémon. Whatever is missing when their turn starts is what they owe, and they make those Catch-up
Picks and their current Pick in that one turn. After the last round, Coaches who still owe Picks
keep getting turns, in the same snake order, until every Roster is full.
"""

from __future__ import annotations

from collections.abc import Collection, Iterable, Mapping, Sequence
from dataclasses import dataclass
from functools import cached_property
from heapq import nsmallest


class DraftError(Exception):
    """A refused step. `code` is stable; the message is written for the Coach."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class Draftable:
    """A Pokémon on the Tier List that may be drafted."""

    points: int
    species: str  # what the Species Clause compares: formes of one Pokémon share it
    tera_points: int | None  # what it costs as a Tera Captain; None: it can't be one


@dataclass(frozen=True)
class DraftRules:
    order: tuple[int, ...]  # Coach Slot ids, in first-round order
    roster_size: int
    point_budget: int
    pool: Mapping[str, Draftable]  # by species id
    tera_captains: int  # how many each Coach may have
    tera_budget: int  # the most those may cost together

    @cached_property
    def captain_prices(self) -> dict[str, int]:
        """What each Pokémon that may be a Tera Captain costs as one."""
        return {s: d.tera_points for s, d in self.pool.items() if d.tera_points is not None}


@dataclass(frozen=True)
class Pick:
    slot_id: int
    species_id: str
    points: int  # its Point Value; a Tera Captain costs its captain price instead
    captain: bool = False


@dataclass(frozen=True)
class Skip:
    """A turn that ended with Picks still owed, because the Pick Timer ran out."""

    slot_id: int


Event = Pick | Skip


@dataclass(frozen=True)
class LoggedPick:
    """A Pick with where it falls in the Draft."""

    pick: Pick
    round: int  # the round this Pick was for
    catch_up: bool  # made in a later turn than that round's


@dataclass(frozen=True)
class Turn:
    slot_id: int
    round: int
    picks_left: int  # Picks to make before this turn ends, Catch-up Picks included


class Draft:
    """A Draft at one moment. Immutable: each step returns the next one."""

    def __init__(self, rules: DraftRules, events: Iterable[Event] = ()) -> None:
        if not rules.order:
            raise DraftError("empty-pool", "This pool has no coaches.")
        self.rules = rules
        self.events: tuple[Event, ...] = tuple(events)
        self.rosters: dict[int, list[Pick]] = {slot: [] for slot in rules.order}
        self.log: list[LoggedPick] = []
        self._turn = 0
        for event in self.events:
            self._apply(event)

    # --- Order ---------------------------------------------------------------------------------

    def _at(self, turn: int) -> tuple[int, int]:
        """(round, slot) of a turn. Rounds count from 1; odd ones go forward, even ones back."""
        n = len(self.rules.order)
        index, position = divmod(turn, n)
        return index + 1, self.rules.order[position if index % 2 == 0 else n - 1 - position]

    def _picks_left(self, turn: int) -> int:
        round_, slot = self._at(turn)
        return min(round_, self.rules.roster_size) - len(self.rosters[slot])

    def _apply(self, event: Event) -> None:
        turn = self.turn
        assert turn is not None, "event after the Draft ended"
        assert turn.slot_id == event.slot_id, "event out of turn"
        if isinstance(event, Pick):
            roster = self.rosters[event.slot_id]
            roster.append(event)
            self.log.append(LoggedPick(event, round=len(roster), catch_up=len(roster) < turn.round))
            if self._picks_left(self._turn) > 0:
                return
        self._turn += 1
        while not self.done and self._picks_left(self._turn) <= 0:
            self._turn += 1

    @property
    def done(self) -> bool:
        return all(len(r) >= self.rules.roster_size for r in self.rosters.values())

    @property
    def turn(self) -> Turn | None:
        """Whose turn it is, or None once every Roster is full."""
        if self.done:
            return None
        round_, slot = self._at(self._turn)
        return Turn(slot, round_, self._picks_left(self._turn))

    def upcoming(self, count: int) -> list[int]:
        """Whose turns come after this one if everybody picks, for the "up next" list."""
        if self.done:
            return []
        size = self.rules.roster_size
        full = {slot for slot, roster in self.rosters.items() if len(roster) >= size}
        full |= {self._at(self._turn)[1]} if self._at(self._turn)[0] >= size else set()
        found: list[int] = []
        turn = self._turn + 1
        while len(found) < count and len(full) < len(self.rosters):
            round_, slot = self._at(turn)
            if slot not in full:
                found.append(slot)
                if round_ >= size:
                    full.add(slot)
            turn += 1
        return found

    @property
    def in_catch_up_rounds(self) -> bool:
        """Every regular round is over and some Coaches still owe Picks."""
        return not self.done and self._at(self._turn)[0] > self.rules.roster_size

    @property
    def nobody_is_picking(self) -> bool:
        """Every Coach who still needs Pokémon has been skipped since the last Pick."""
        waiting = {s for s, r in self.rosters.items() if len(r) < self.rules.roster_size}
        last_pick = max((i for i, e in enumerate(self.events) if isinstance(e, Pick)), default=-1)
        skipped: set[int] = set()
        everyone = False
        for event in self.events[last_pick + 1 :]:
            skipped.add(event.slot_id)
            everyone = skipped >= waiting
            if everyone:
                skipped = set()  # an Admin resumed: count from the start again
        return everyone

    def owed(self, slot_id: int) -> int:
        """Skipped Picks this Coach has yet to make up, not counting a turn they're in now."""
        n = len(self.rules.order)
        finished, position = divmod(self._turn, n)
        place = self.rules.order.index(slot_id)
        place = place if finished % 2 == 0 else n - 1 - place
        rounds = min(finished + (1 if place < position else 0), self.rules.roster_size)
        return max(0, rounds - len(self.rosters[slot_id]))

    # --- Points --------------------------------------------------------------------------------

    @cached_property
    def taken(self) -> frozenset[str]:
        return frozenset(p.species_id for roster in self.rosters.values() for p in roster)

    def points_left(self, slot_id: int) -> int:
        roster = self.rosters[slot_id]
        captains = [p.species_id for p in roster if p.captain]
        return self.rules.point_budget - points_spent(roster, captains, self.rules.captain_prices)

    def most_for_next_pick(self, slot_id: int) -> int:
        """The most this Coach can spend now and still fill their Roster from what's left."""
        after = self.rules.roster_size - len(self.rosters[slot_id]) - 1
        cheapest = nsmallest(
            after, (d.points for s, d in self.rules.pool.items() if s not in self.taken)
        )
        return self.points_left(slot_id) - sum(cheapest)

    # --- Steps ---------------------------------------------------------------------------------

    def pick(self, slot_id: int, species_id: str, *, captain: bool = False) -> Draft:
        """Draft a Pokémon, as one of the Coach's Tera Captains if `captain`."""
        turn = self.turn
        if turn is None:
            raise DraftError("draft-over", "This draft is finished.")
        if turn.slot_id != slot_id:
            raise DraftError("not-your-turn", "It isn't your turn.")
        entry = self.rules.pool.get(species_id)
        if entry is None:
            raise DraftError("not-draftable", "That Pokémon can't be drafted this season.")
        if species_id in self.taken:
            raise DraftError("taken", "Someone in this pool already has that Pokémon.")
        held = (self.rules.pool.get(p.species_id) for p in self.rosters[slot_id])
        mine = {d.species for d in held if d}
        if entry.species in mine:
            raise DraftError("same-species", "You already have another forme of that Pokémon.")
        cost = entry.tera_points if captain else entry.points
        if cost is None:
            raise DraftError("cannot-be-captain", "That Pokémon can't be a Tera Captain.")
        if cost > self.points_left(slot_id):
            raise DraftError(
                "over-budget",
                f"That costs {cost} points and you have {self.points_left(slot_id)} left.",
            )
        most = self.most_for_next_pick(slot_id)
        if cost > most:
            raise DraftError(
                "cannot-fill-roster",
                f"You can spend at most {most} on this pick, or you couldn't fill your roster.",
            )
        pick = Pick(slot_id, species_id, entry.points, captain)
        if captain:
            roster = [*self.rosters[slot_id], pick]
            check_tera_captains(
                roster,
                [p.species_id for p in roster if p.captain],
                self.rules.captain_prices,
                most=self.rules.tera_captains,
                tera_budget=self.rules.tera_budget,
                point_budget=self.rules.point_budget,
            )
        return Draft(self.rules, (*self.events, pick))

    def skip(self) -> Draft:
        """The Pick Timer ran out: whatever wasn't picked this turn is owed."""
        turn = self.turn
        if turn is None:
            raise DraftError("draft-over", "This draft is finished.")
        return Draft(self.rules, (*self.events, Skip(turn.slot_id)))

    def undo(self) -> Draft:
        """Take back the last Pick or Skipped Pick; that Coach is on the clock again."""
        if not self.events:
            raise DraftError("nothing-to-undo", "Nothing has happened yet.")
        return Draft(self.rules, self.events[:-1])


def points_spent(
    roster: Iterable[Pick], captains: Collection[str], captain_prices: Mapping[str, int]
) -> int:
    """What a Roster costs: a Tera Captain costs its captain price instead of its Point Value. One
    whose captain price an Admin has since taken away costs what it was drafted for."""
    return sum(
        captain_prices.get(p.species_id, p.points) if p.species_id in captains else p.points
        for p in roster
    )


def check_tera_captains(
    roster: Sequence[Pick],
    chosen: Collection[str],
    captain_prices: Mapping[str, int],
    *,
    most: int,
    tera_budget: int,
    point_budget: int,
) -> None:
    """Raise unless these Pokémon may be this Roster's Tera Captains. Their captain prices count
    against two limits: `tera_budget` for the captains alone, and `point_budget` for the Roster."""
    if len(set(chosen)) != len(chosen) or not set(chosen) <= {p.species_id for p in roster}:
        raise DraftError("not-on-roster", "Tera Captains must be different Pokémon on your roster.")
    if len(chosen) > most:
        raise DraftError("too-many-captains", f"You can name at most {most} Tera Captains.")
    if not set(chosen) <= captain_prices.keys():
        raise DraftError("cannot-be-captain", "One of those Pokémon can't be a Tera Captain.")
    total = sum(captain_prices[s] for s in chosen)
    if total > tera_budget:
        raise DraftError(
            "captains-over-budget",
            f"Those Tera Captains cost {total} points together; the limit is {tera_budget}.",
        )
    spent = points_spent(roster, chosen, captain_prices)
    if spent > point_budget:
        raise DraftError(
            "roster-over-budget",
            f"With that choice your roster costs {spent} points; the limit is {point_budget}.",
        )
