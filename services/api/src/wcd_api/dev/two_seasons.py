"""For the site's browser tests: two Seasons where the same two Coaches drafted the exact same Teams
and still have a Match to play in each. Drafting and scheduling have browser tests of their own.

    python -m wcd_api.dev.two_seasons <league id> <Discord username> <Discord username>

Prints each Season's name and its Match's id as JSON. Writes to WCD_DATABASE_URL."""

from __future__ import annotations

import json
import sys
from dataclasses import replace
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from wcd_api.access.store import coaches, slots
from wcd_api.schedule.rules import Pairing
from wcd_api.schedule.store import PlannedMatch, PlannedWeek, ScheduleStore
from wcd_api.schedule.tables import matches, weeks
from wcd_api.stores import get_engine, get_seasons

TEAMS = (("mudsdale", "sandaconda"), ("blissey", "snorlax"))


def seed(league_id: int, usernames: tuple[str, str]) -> list[dict[str, str | int]]:
    seasons, engine = get_seasons(), get_engine()
    with engine.connect() as db:
        slot_of = {
            row.discord_username.lower(): row.id
            for row in db.execute(
                select(slots.c.id, coaches.c.discord_username)
                .join(coaches, coaches.c.id == slots.c.coach_id)
                .where(slots.c.league_id == league_id)
            )
        }
    first, second = (slot_of[name.lower()] for name in usernames)
    today = datetime.now(UTC).date()
    made: list[dict[str, str | int]] = []
    for name, starts_on in (("Season 1", today - timedelta(days=7)), ("Season 2", today)):
        season = seasons.create_season(league_id, name)
        seasons.update_settings(
            season.id, name, replace(season.settings, roster_size=2, tera_captains=1)
        )
        pool_id = season.pools[0].id
        seasons.set_order(pool_id, [first, second])
        seasons.start_draft(pool_id)
        # A snake draft: first, second, second, first.
        seasons.pick(pool_id, first, TEAMS[0][0], captain=True)
        seasons.pick(pool_id, second, TEAMS[1][0])
        seasons.pick(pool_id, second, TEAMS[1][1])
        seasons.pick(pool_id, first, TEAMS[0][1])
        week = PlannedWeek("regular", starts_on, (PlannedMatch(Pairing(first, second), None),))
        ScheduleStore(engine).save(seasons.season(season.id), [week])
        with engine.connect() as db:
            match_id = db.execute(
                select(matches.c.id)
                .join(weeks, weeks.c.id == matches.c.week_id)
                .where(weeks.c.season_id == season.id)
            ).scalar_one()
        made.append({"season": name, "match": match_id})
    return made


if __name__ == "__main__":
    print(json.dumps(seed(int(sys.argv[1]), (sys.argv[2], sys.argv[3]))))
