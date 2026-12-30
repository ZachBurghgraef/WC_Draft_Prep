"""The one answer to who is on a Coach's Roster. Seam: `SeasonStore.roster`.
Zach drafts Star (19, or 22 as a Tera Captain) and Mon 3; Misty has Mon 1 and Mon 2 (1 each)."""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta

import pytest
from match_fixtures import SERVER, add_match, link_names, press
from room_fixtures import Room, configure

from wcd_api.schedule.rules import trade_starts
from wcd_api.season.draft import DraftError
from wcd_api.season.rosters import CoachRoster
from wcd_api.season.store import SeasonError


def roster(room: Room, slot: int, season_id: int | None = None) -> CoachRoster:
    found = room.league.seasons.roster(season_id or room.season_id, slot)
    assert found is not None
    return found


def held(room: Room, slot: int, season_id: int | None = None) -> list[str]:
    return [p.species_id for p in roster(room, slot, season_id).now.pokemon]


def test_a_trade_changes_who_is_on_it_but_not_who_ever_was(room: Room) -> None:
    room.finish()
    seasons = room.league.seasons
    seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    seasons.trade(room.pool, room.misty_slot, "mon9", "mon10")
    misty = roster(room, room.misty_slot)
    assert held(room, room.misty_slot) == ["mon10", "mon2"]
    assert misty.now.species == {"mon10", "mon2"}
    assert misty.ever == {"mon1", "mon2", "mon9", "mon10"}
    assert misty.trades_made == 2
    zach = roster(room, room.zach_slot)
    assert (set(zach.now.species), zach.trades_made) == ({"star", "mon3"}, 0)


def test_trading_away_a_tera_captain_gives_back_its_captain_price(room: Room) -> None:
    room.finish()
    seasons = room.league.seasons
    assert roster(room, room.zach_slot).points_left == 90 - 19 - 1
    seasons.name_tera_captains(room.pool, room.zach_slot, ["star"])
    assert roster(room, room.zach_slot).now.tera_captains == ("star",)
    assert roster(room, room.zach_slot).points_left == 90 - 22 - 1
    seasons.trade(room.pool, room.zach_slot, "star", "mon9")
    assert roster(room, room.zach_slot).now.tera_captains == ()
    assert roster(room, room.zach_slot).points_left == 90 - 1 - 1


def test_picks_count_as_soon_as_they_are_made(room: Room) -> None:
    assert room.pick(room.zach, "star", captain=True) == "ok"
    zach = roster(room, room.zach_slot)
    assert held(room, room.zach_slot) == ["star"]
    assert zach.now == zach.upcoming
    assert zach.now.tera_captains == ("star",)
    assert not zach.final
    assert zach.problems == ()  # a Draft that's still running isn't a broken rule
    assert roster(room, room.misty_slot).now.pokemon == ()


def test_only_a_finished_draft_makes_it_final(room: Room) -> None:
    room.finish()
    assert roster(room, room.zach_slot).final


def test_asking_leaves_the_draft_s_clock_alone(room: Room) -> None:
    room.league.clock.advance(timedelta(seconds=301))
    before = room.league.seasons.version(room.pool)
    assert roster(room, room.zach_slot).now.pokemon == ()
    assert room.league.seasons.version(room.pool) == before


def test_there_is_none_before_the_draft_or_without_a_pool(waiting: Room) -> None:
    seasons = waiting.league.seasons
    assert seasons.roster(waiting.season_id, waiting.misty_slot) is None
    assert waiting.admin("start") == "ok"
    brock, _ = waiting.league.coach("brock")
    assert seasons.roster(waiting.season_id, brock) is None
    with pytest.raises(SeasonError):
        seasons.roster(999, waiting.misty_slot)


def test_overlapping_seasons_each_have_their_own(room: Room) -> None:
    room.finish()
    seasons = room.league.seasons
    second = seasons.create_season(room.league.league_id, "Season 2")
    pool = second.pools[0].id
    seasons.set_order(pool, [room.misty_slot, room.zach_slot])
    assert seasons.roster(second.id, room.misty_slot) is None
    seasons.start_draft(pool)
    seasons.pick(pool, room.misty_slot, "star")
    seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    assert held(room, room.misty_slot, second.id) == ["star"]
    assert held(room, room.misty_slot) == ["mon9", "mon2"]


# --- Trades and weeks. The clock starts on Monday 2027-01-04, 7 AM Eastern, and the Weekly Deadline
# is Thursday, 11:59 PM Eastern.

TO_FRIDAY = timedelta(days=4)
TO_NEXT_MONDAY = timedelta(days=3)


@pytest.fixture
def in_season(room: Room) -> Room:
    room.finish()
    add_match(room, 1, starts=date(2027, 1, 4))
    add_match(room, 2, starts=date(2027, 1, 11))
    return room


def may_bring(room: Room, *species: str) -> bool:
    r = room.league.client.post(
        "/battle-server/team-check",
        json={"name": "Misty W", "team": [{"species": s} for s in species]},
        headers=SERVER,
    )
    return bool(r.json()["problems"] == [])


def test_a_trade_before_the_weekly_deadline_counts_that_week(in_season: Room) -> None:
    room = in_season
    room.league.clock.advance(timedelta(days=3, hours=16))  # Thursday, 11 PM
    room.league.seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    assert held(room, room.misty_slot) == ["mon9", "mon2"]


def test_a_later_trade_counts_from_the_next_week(in_season: Room) -> None:
    room = in_season
    link_names(room.league)
    press(room, 1, "misty")
    room.league.clock.advance(TO_FRIDAY)
    room.league.seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    misty = roster(room, room.misty_slot)
    assert held(room, room.misty_slot) == ["mon1", "mon2"]
    assert [p.species_id for p in misty.upcoming.pokemon] == ["mon9", "mon2"]
    assert may_bring(room, "Mon 1", "Mon 2")
    assert not may_bring(room, "Mon 9")
    room.league.clock.advance(TO_NEXT_MONDAY)
    assert held(room, room.misty_slot) == ["mon9", "mon2"]
    assert may_bring(room, "Mon 9", "Mon 2")
    assert not may_bring(room, "Mon 1")


def test_the_pokemon_are_dropped_and_taken_at_once_all_the_same(in_season: Room) -> None:
    room = in_season
    room.league.clock.advance(TO_FRIDAY)
    seasons = room.league.seasons
    seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    with pytest.raises(DraftError, match="already has"):
        seasons.trade(room.pool, room.zach_slot, "mon3", "mon9")
    seasons.trade(room.pool, room.zach_slot, "mon3", "mon1")
    assert held(room, room.zach_slot) == ["star", "mon3"]
    assert held(room, room.misty_slot) == ["mon1", "mon2"]
    seasons.trade(room.pool, room.misty_slot, "mon9", "mon10")  # a second one the same weekend
    room.league.clock.advance(TO_NEXT_MONDAY)
    assert held(room, room.zach_slot) == ["star", "mon1"]
    assert held(room, room.misty_slot) == ["mon10", "mon2"]


def test_a_captain_traded_away_late_is_one_until_the_trade_starts(in_season: Room) -> None:
    room = in_season
    seasons = room.league.seasons
    seasons.name_tera_captains(room.pool, room.misty_slot, ["mon1"])
    room.league.clock.advance(TO_FRIDAY)
    seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    seasons.name_tera_captains(room.pool, room.misty_slot, ["mon9"])
    misty = roster(room, room.misty_slot)
    assert misty.now.tera_captains == ("mon1",)
    assert misty.upcoming.tera_captains == ("mon9",)
    room.league.clock.advance(TO_NEXT_MONDAY)
    assert roster(room, room.misty_slot).now.tera_captains == ("mon9",)


def test_a_captain_on_the_way_out_never_makes_one_too_many(in_season: Room) -> None:
    room = in_season
    assert configure(room.league, room.season_id, roster_size=2, tera_captains=1) == 204
    seasons = room.league.seasons
    seasons.name_tera_captains(room.pool, room.misty_slot, ["mon1"])
    room.league.clock.advance(TO_FRIDAY)
    seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    seasons.name_tera_captains(room.pool, room.misty_slot, ["mon2"])
    assert roster(room, room.misty_slot).now.tera_captains == ("mon1",)
    room.league.clock.advance(TO_NEXT_MONDAY)
    assert roster(room, room.misty_slot).now.tera_captains == ("mon2",)


def test_a_trade_that_counts_stays_when_the_deadline_moves(in_season: Room) -> None:
    room = in_season
    room.league.seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")  # Monday
    room.league.clock.advance(timedelta(hours=1))
    assert configure(room.league, room.season_id, deadline_day=0, deadline_time="00:00") == 204
    assert held(room, room.misty_slot) == ["mon9", "mon2"]
    room.league.seasons.trade(room.pool, room.misty_slot, "mon9", "mon1")
    assert held(room, room.misty_slot) == ["mon9", "mon2"]


def test_the_league_sees_when_a_trade_starts(in_season: Room) -> None:
    room = in_season
    room.league.clock.advance(TO_FRIDAY)
    room.league.seasons.trade(room.pool, room.misty_slot, "mon1", "mon9")
    r = room.league.client.get(f"/seasons/{room.season_id}/trades", headers=room.zach)
    [trade] = r.json()["trades"]
    assert datetime.fromisoformat(trade["starts_at"]) == datetime(2027, 1, 11, 5, tzinfo=UTC)
    misty = next(c for c in room.see()["coaches"] if c["slot_id"] == room.misty_slot)
    assert [p["species_id"] for p in misty["current"]] == ["mon1", "mon2"]
    assert [p["species_id"] for p in misty["upcoming"]] == ["mon9", "mon2"]


def test_a_trade_after_the_last_weeks_deadline_starts_when_that_week_is_over() -> None:
    def starts(day: int) -> datetime:
        made = datetime(2027, 1, day, 17, tzinfo=UTC)
        return trade_starts(made, [date(2027, 1, 4)], 3, "23:59", "America/New_York")

    assert starts(8) == datetime(2027, 1, 11, 5, tzinfo=UTC)
    assert starts(3) == datetime(2027, 1, 3, 17, tzinfo=UTC)  # before the first week
    assert starts(20) == datetime(2027, 1, 20, 17, tzinfo=UTC)  # after the last
