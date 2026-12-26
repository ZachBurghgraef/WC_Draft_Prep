"""Whether a finished Roster fits its Season's rules, with no clock, database or network.

An Admin may correct the rules once every Draft is finished, so a Roster that was allowed when it
was drafted may not fit them any more. It stays as it is and says what's wrong.
"""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence

from wcd_api.season.draft import DraftRules, Pick, points_spent


def roster_problems(
    roster: Sequence[Pick],
    captains: Collection[str],
    rules: DraftRules,
    names: Mapping[str, str],
) -> list[str]:
    """Every rule this Roster breaks, written for the Coach. Empty: it fits."""
    prices = rules.captain_prices
    problems = []
    if len(roster) != rules.roster_size:
        problems.append(f"It has {len(roster)} Pokémon; the rules say {rules.roster_size}.")
    spent = points_spent(roster, captains, prices)
    if spent > rules.point_budget:
        problems.append(f"It costs {spent} points; the budget is {rules.point_budget}.")
    if len(captains) > rules.tera_captains:
        problems.append(
            f"It has {len(captains)} Tera Captains; the limit is {rules.tera_captains}."
        )
    on_captains = points_spent([p for p in roster if p.species_id in captains], captains, prices)
    if on_captains > rules.tera_budget:
        problems.append(
            f"Its Tera Captains cost {on_captains} points together; "
            f"the limit is {rules.tera_budget}."
        )
    for pick in roster:
        name = names.get(pick.species_id, pick.species_id)
        if pick.species_id not in rules.pool:
            problems.append(f"{name} can't be drafted this season.")
        elif pick.species_id in captains and pick.species_id not in prices:
            problems.append(f"{name} can't be a Tera Captain.")
    return problems
