"""Every Coach's Roster, with no clock, database or network.

A Roster is worked out from what was drafted, the Free Agent Trades since, the Tera Captains, and
what the Season's rules say they cost. This is the one place that puts them together. Ask
`SeasonStore.roster` for one Coach's.

A trade made after a week's Weekly Deadline starts with the next week. So a Roster has two sides:
the one a Coach plays with `now`, and the `upcoming` one with every trade they've made. What they
may still trade, spend or name goes by `upcoming`.
"""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass

from wcd_api.season.draft import Draft, DraftRules, Pick, points_spent
from wcd_api.season.fit import roster_problems
from wcd_api.season.trades import Trade, after_trades


@dataclass(frozen=True)
class Held:
    # In the order drafted. A Pokémon from a trade has the place of the one it replaced.
    pokemon: tuple[Pick, ...]
    tera_captains: tuple[str, ...]  # species ids

    @property
    def species(self) -> frozenset[str]:
        return frozenset(p.species_id for p in self.pokemon)


@dataclass(frozen=True)
class CoachRoster:
    """One Coach's Roster in one Season."""

    now: Held
    upcoming: Held
    ever: frozenset[str]  # species ids, with everything traded away since the Draft
    points_left: int  # after every trade, with Tera Captains at their captain price
    trades_made: int
    final: bool  # the Pool's Draft is over, so only trades change it
    problems: tuple[str, ...]  # why a final one, after every trade, doesn't fit the Season's rules


def coach_rosters(
    draft: Draft,
    trades: Sequence[Trade],
    started: Collection[int],
    captains: Mapping[int, Sequence[str]],
    *,
    rules: DraftRules,
    names: Mapping[str, str],
    final: bool,
) -> dict[int, CoachRoster]:
    """Everyone's in a Pool, by Coach Slot. `started` says which of `trades` count this week, from
    0. `captains` are the ones named, after every trade. `rules` are the Season's now, which an
    Admin may have corrected since the Draft."""
    upcoming = after_trades(draft.rosters, trades)
    now = after_trades(draft.rosters, [t for i, t in enumerate(trades) if i in started])
    rosters = {}
    for slot, roster in upcoming.items():
        own = [(i, t) for i, t in enumerate(trades) if t.slot_id == slot]
        named = tuple(captains.get(slot, ()))
        # Whoever a trade drops is still a captain until it starts, unless the Coach has filled
        # that place with someone they can already use.
        leaving = [t.dropped for i, t in own if i not in started and t.dropped_captain]
        playing = {p.species_id for p in now[slot]}
        captains_now = [s for s in (*named, *leaving) if s in playing][: rules.tera_captains]
        rosters[slot] = CoachRoster(
            now=Held(tuple(now[slot]), tuple(captains_now)),
            upcoming=Held(tuple(roster), named),
            ever=frozenset(
                [*(p.species_id for p in draft.rosters[slot]), *(t.added for _, t in own)]
            ),
            points_left=rules.point_budget - points_spent(roster, named, rules.captain_prices),
            trades_made=len(own),
            final=final,
            problems=tuple(roster_problems(roster, named, rules, names)) if final else (),
        )
    return rosters
