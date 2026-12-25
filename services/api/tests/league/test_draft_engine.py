"""M2: Live snake draft. Seam: the draft engine. Feed it a league setup and a sequence
of picks and timeouts; assert order, Skipped and Catch-up Picks, legality, budgets
and final Rosters. Pure logic, no UI. The clock, pausing and undo by an Admin are in
`test_draft_room.py`.
"""

from __future__ import annotations

import pytest

from wcd_api.season.draft import (
    Draft,
    Draftable,
    DraftError,
    DraftRules,
    Pick,
    check_tera_captains,
    points_spent,
)

A, B, C = 1, 2, 3


def rules(
    *, order: tuple[int, ...] = (A, B, C), size: int = 3, budget: int = 90, cost: int = 1
) -> DraftRules:
    pool = {f"mon{i}": Draftable(cost, f"mon{i}", cost) for i in range(40)}
    pool |= {
        "star": Draftable(19, "star", 22),
        "rotomwash": Draftable(8, "rotom", 8),
        "rotomheat": Draftable(7, "rotom", None),
    }
    return DraftRules(order, size, budget, pool, tera_captains=2, tera_budget=25)


def pick_any(draft: Draft) -> Draft:
    turn = draft.turn
    assert turn is not None
    return draft.pick(turn.slot_id, next(s for s in draft.rules.pool if s not in draft.taken))


def on_the_clock(draft: Draft) -> int | None:
    return draft.turn.slot_id if draft.turn else None


def refusal(draft: Draft, slot: int, species: str, *, captain: bool = False) -> str:
    with pytest.raises(DraftError) as err:
        draft.pick(slot, species, captain=captain)
    return err.value.code


def test_snake_order_reverses_every_round() -> None:
    draft, order = Draft(rules()), []
    assert draft.upcoming(20) == [B, C, C, B, A, A, B, C]
    while draft.turn:
        order.append(draft.turn.slot_id)
        draft = pick_any(draft)
    assert order == [A, B, C, C, B, A, A, B, C]


def test_only_the_coach_whose_turn_it_is_can_pick() -> None:
    draft = Draft(rules())
    assert refusal(draft, B, "mon0") == "not-your-turn"
    assert refusal(draft, 99, "mon0") == "not-your-turn"  # a Coach from another Pool


def test_pick_over_budget_is_rejected() -> None:
    draft = Draft(rules(size=1, budget=18))
    assert refusal(draft, A, "star") == "over-budget"
    assert Draft(rules(size=1, budget=19)).pick(A, "star").points_left(A) == 0


def test_a_pick_must_leave_enough_points_to_fill_the_roster() -> None:
    # Two more Pokémon at 1 point each still have to fit.
    assert refusal(Draft(rules(budget=20)), A, "star") == "cannot-fill-roster"
    assert Draft(rules(budget=21)).pick(A, "star").points_left(A) == 2


def test_banned_or_already_drafted_species_is_rejected() -> None:
    draft = Draft(rules()).pick(A, "mon0")
    assert refusal(draft, B, "mon0") == "taken"
    assert refusal(draft, B, "koraidon") == "not-draftable"


def test_a_coach_cannot_draft_two_formes_of_one_pokemon_but_others_can_take_the_second() -> None:
    draft = Draft(rules(order=(A, B))).pick(A, "rotomwash").pick(B, "rotomheat")
    assert [p.species_id for p in draft.rosters[B]] == ["rotomheat"]
    draft = Draft(rules(order=(A,))).pick(A, "rotomwash")
    assert refusal(draft, A, "rotomheat") == "same-species"


def test_timer_expiry_records_a_skipped_pick_and_moves_on() -> None:
    draft = Draft(rules()).skip()
    assert on_the_clock(draft) == B
    assert (draft.owed(A), draft.owed(B)) == (1, 0)
    assert draft.rosters[A] == []


def test_skipped_coach_owes_a_catch_up_pick_on_their_next_turn() -> None:
    draft = Draft(rules()).skip()
    for _ in range(4):  # B, C, C, B
        assert refusal(draft, A, "mon30") == "not-your-turn"  # not before their next turn
        draft = pick_any(draft)
    assert draft.turn is not None
    assert (draft.turn.slot_id, draft.turn.picks_left) == (A, 2)
    draft = draft.pick(A, "mon20")
    assert on_the_clock(draft) == A  # still their turn
    draft = draft.pick(A, "mon21")
    assert [(p.round, p.catch_up) for p in draft.log if p.pick.slot_id == A] == [
        (1, True),
        (2, False),
    ]
    assert draft.turn is not None
    assert (draft.turn.round, draft.turn.slot_id, draft.turn.picks_left) == (3, A, 1)


def test_owed_catch_up_picks_stack() -> None:
    draft = Draft(rules(order=(A, B))).skip()
    draft = pick_any(pick_any(draft)).skip()  # B, B, then A misses again
    assert draft.owed(A) == 2
    assert draft.turn is not None
    assert (draft.turn.slot_id, draft.turn.picks_left) == (A, 3)


def test_running_out_of_time_part_way_owes_only_what_was_not_picked() -> None:
    draft = Draft(rules(order=(A, B))).skip()
    draft = pick_any(pick_any(draft))
    draft = draft.pick(A, "mon20").skip()
    assert draft.owed(A) == 1
    assert [p.species_id for p in draft.rosters[A]] == ["mon20"]


def test_coaches_still_owing_after_the_last_round_get_more_turns() -> None:
    draft = Draft(rules(order=(A, B), size=1)).skip().skip()
    assert draft.in_catch_up_rounds
    assert on_the_clock(draft) == B  # the snake carries on: round 2 runs backwards
    draft = pick_any(draft)
    assert on_the_clock(draft) == A
    draft = pick_any(draft)
    assert draft.done


def test_draft_ends_when_every_roster_is_full() -> None:
    draft = Draft(rules())
    while not draft.done:
        draft = pick_any(draft)
    assert {len(r) for r in draft.rosters.values()} == {3}
    assert draft.turn is None
    assert draft.upcoming(5) == []
    assert refusal(draft, A, "mon30") == "draft-over"


def test_undo_puts_the_coach_back_on_the_clock_and_frees_the_pokemon() -> None:
    draft = Draft(rules()).pick(A, "star").undo()
    assert (on_the_clock(draft), draft.points_left(A)) == (A, 90)
    assert draft.pick(A, "star").taken == {"star"}
    with pytest.raises(DraftError, match="Nothing"):
        Draft(rules()).undo()


def test_a_skip_can_be_undone_too() -> None:
    draft = Draft(rules()).skip().undo()
    assert (on_the_clock(draft), draft.owed(A)) == (A, 0)


def test_it_notices_when_nobody_is_picking() -> None:
    draft = Draft(rules()).skip().skip()
    assert not draft.nobody_is_picking
    draft = draft.skip()
    assert draft.nobody_is_picking
    assert not draft.skip().nobody_is_picking  # one more after an Admin resumed isn't enough


def test_one_coach_missing_two_turns_in_a_row_does_not_look_like_everybody() -> None:
    draft = Draft(rules(order=(A, B))).pick(A, "mon0").skip().skip()  # B ends round 1, starts 2
    assert not draft.nobody_is_picking
    assert on_the_clock(draft) == A


ROSTER = [Pick(A, "star", 19), Pick(A, "mid", 6), Pick(A, "big", 7), Pick(A, "low", 1)]
CAPTAIN_PRICES = {"star": 22, "mid": 3, "low": 4}  # "big" can't be a Tera Captain


def captains(*chosen: str, point_budget: int = 90) -> str:
    """ "ok" or the refusal's code."""
    try:
        check_tera_captains(
            ROSTER, chosen, CAPTAIN_PRICES, most=2, tera_budget=25, point_budget=point_budget
        )
    except DraftError as err:
        return err.code
    return "ok"


def test_tera_captains_come_from_the_roster_within_the_25_point_cap() -> None:
    assert captains() == "ok"
    assert captains("star", "mid") == "ok"  # exactly 25 at their captain prices
    assert captains("star", "low") == "captains-over-budget"
    assert captains("star", "mid", "low") == "too-many-captains"
    assert captains("mid", "mid") == "not-on-roster"
    assert captains("pikachu") == "not-on-roster"
    assert captains("big") == "cannot-be-captain"


def test_a_tera_captain_costs_its_captain_price_instead_of_its_points() -> None:
    assert points_spent(ROSTER, [], CAPTAIN_PRICES) == 33
    assert points_spent(ROSTER, ["star"], CAPTAIN_PRICES) == 36
    assert captains("star", point_budget=36) == "ok"
    assert captains("star", point_budget=35) == "roster-over-budget"
    assert captains("star", "mid", point_budget=33) == "ok"  # one dearer, one cheaper


def test_a_pick_can_be_made_a_tera_captain_at_its_captain_price() -> None:
    draft = Draft(rules(order=(A,))).pick(A, "star", captain=True)
    assert (draft.points_left(A), draft.most_for_next_pick(A)) == (68, 67)  # 90, less 22
    assert draft.pick(A, "mon1").points_left(A) == 67
    assert draft.undo().points_left(A) == 90


def test_a_tera_captain_pick_has_to_fit_every_limit() -> None:
    alone = Draft(rules(order=(A,)))
    assert refusal(alone, A, "rotomheat", captain=True) == "cannot-be-captain"
    star = alone.pick(A, "star", captain=True)
    assert refusal(star, A, "rotomwash", captain=True) == "captains-over-budget"  # 22 + 8
    two = star.pick(A, "mon1", captain=True)
    assert refusal(two, A, "mon2", captain=True) == "too-many-captains"
    # Star is 19 points, so only its captain price is too much here.
    tight = Draft(rules(order=(A,), budget=23))
    assert refusal(tight, A, "star", captain=True) == "cannot-fill-roster"
    assert tight.pick(A, "star").points_left(A) == 4
    assert refusal(Draft(rules(order=(A,), budget=21)), A, "star", captain=True) == "over-budget"
