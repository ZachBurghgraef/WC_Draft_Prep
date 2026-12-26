"""M4: Standings. Seam: played Matches in, ordered table out."""

from typing import Literal

from wcd_api.schedule.rules import MatchResult, Pairing, Standing, standings

ASH, BROCK, MISTY, GARY = 1, 2, 3, 4


def beat(
    winner: int, loser: int, margin: int = 1, result: Literal["battle", "forfeit"] = "battle"
) -> MatchResult:
    return MatchResult(Pairing(loser, winner), result, winner, margin)


def order(table: list[Standing]) -> list[int]:
    return [s.slot_id for s in table]


def test_orders_by_wins() -> None:
    table = standings([ASH, BROCK, MISTY], [beat(MISTY, ASH), beat(MISTY, BROCK), beat(BROCK, ASH)])
    assert table == [
        Standing(MISTY, 1, 2, 0, 2),
        Standing(BROCK, 2, 1, 1, 0),
        Standing(ASH, 3, 0, 2, -2),
    ]


def test_breaks_ties_by_differential() -> None:
    results = [beat(ASH, MISTY, 2), beat(BROCK, GARY, 5)]
    assert order(standings([ASH, BROCK, MISTY, GARY], results)) == [BROCK, ASH, MISTY, GARY]


def test_then_by_head_to_head() -> None:
    # Ash and Brock are both 1-1 and level on Differential; Brock beat Ash.
    results = [beat(BROCK, ASH, 2), beat(ASH, MISTY, 3), beat(GARY, BROCK, 1)]
    table = standings([ASH, BROCK, MISTY, GARY], results)
    ash, brock = (next(s for s in table if s.slot_id == c) for c in (ASH, BROCK))
    assert (ash.wins, ash.differential) == (brock.wins, brock.differential) == (1, 1)
    assert order(table).index(BROCK) < order(table).index(ASH)
    assert brock.rank < ash.rank


def test_coaches_level_on_everything_share_a_rank() -> None:
    table = standings([ASH, BROCK, MISTY], [beat(ASH, MISTY, 2), beat(BROCK, MISTY, 2)])
    assert [(s.slot_id, s.rank) for s in table] == [(ASH, 1), (BROCK, 1), (MISTY, 3)]


def test_forfeits_count_as_a_loss_and_minus_three() -> None:
    double = MatchResult(Pairing(MISTY, GARY), "double-forfeit", None, 0)
    table = standings([ASH, BROCK, MISTY, GARY], [beat(ASH, BROCK, 6, "forfeit"), double])
    assert [(s.slot_id, s.wins, s.losses, s.differential) for s in table] == [
        (ASH, 1, 0, 3),
        (BROCK, 0, 1, -3),
        (MISTY, 0, 1, -3),
        (GARY, 0, 1, -3),
    ]


def test_a_match_between_pools_counts_in_each_coachs_own_pool() -> None:
    results = [beat(ASH, MISTY, 4)]
    assert standings([ASH, BROCK], results)[0] == Standing(ASH, 1, 1, 0, 4)
    assert standings([MISTY, GARY], results)[1] == Standing(MISTY, 2, 0, 1, -4)


def test_before_any_match_everyone_is_level() -> None:
    assert [s.rank for s in standings([ASH, BROCK], [])] == [1, 1]
