"""Picks semi-regular draft players and saves all their public draft replays, and the ratings of
everyone they played, in the replay cache.

    uv run python -m wcd_api.replays.collect
    uv run python -m wcd_api.replays.collect --players 60    # keeps the ones it has, adds more

The first run takes a while. After that it keeps the same players and downloads only what is new.
"""

from __future__ import annotations

import argparse
import random
import sys
from collections import defaultdict
from collections.abc import Iterable, Sequence
from datetime import UTC, date, datetime, timedelta
from pathlib import Path

import httpx

from wcd_api.replays.cache import CACHE, ReplayCache
from wcd_api.replays.history import record
from wcd_api.replays.showdown import Listed, Showdown

# Semi-regular: enough games to say something about, spread over months, and against a range of
# people, but not the few who play far more than anyone else.
WINDOW = timedelta(days=150)
GAMES = range(10, 31)
FEWEST_WEEKS = 8
FEWEST_OPPONENTS = 5


def semi_regulars(replays: Iterable[Listed]) -> list[str]:
    games: dict[str, list[tuple[date, str]]] = defaultdict(list)
    for replay in replays:
        if len(replay.players) == 2:
            a, b = replay.players
            games[a].append((replay.played, b))
            games[b].append((replay.played, a))
    return sorted(
        player
        for player, played in games.items()
        if len(played) in GAMES
        and len({day.isocalendar()[:2] for day, _ in played}) >= FEWEST_WEEKS
        and len({opponent for _, opponent in played}) >= FEWEST_OPPONENTS
    )


def main(argv: Sequence[str] | None = None, showdown: Showdown | None = None) -> int:
    args = _arguments(argv)
    showdown = showdown or Showdown()
    with ReplayCache(args.cache) as cache:
        try:
            _choose(cache, showdown, args.players, args.format)
            players = cache.players()
            for n, player in enumerate(players, 1):
                for replay_id in showdown.find(player):
                    cache.replay(replay_id, showdown)
                battles = cache.battles(player)
                for name in {player, *(b.opponent for b in battles)}:
                    cache.ladders(name, showdown)
                print(f"{n}/{len(players)} {player}: {len(battles)} battles, {record(battles)}")
        except httpx.HTTPError as err:
            print(f"Couldn't reach Showdown: {err}. Run it again to carry on.", file=sys.stderr)
            return 1
    print(args.cache)
    return 0


def _choose(cache: ReplayCache, showdown: Showdown, wanted: int, format_id: str) -> None:
    have = cache.players()
    if len(have) >= wanted:
        return
    since = datetime.now(UTC).date() - WINDOW
    found = [p for p in semi_regulars(showdown.played_in(format_id, since)) if p not in have]
    # At random, not the busiest or best, so the sample isn't tilted towards strong players.
    picked = random.sample(found, min(wanted - len(have), len(found)))
    cache.choose(picked)
    print(f"{len(found)} semi-regular {format_id} players found, {len(picked)} added.")


def _arguments(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m wcd_api.replays.collect",
        description="Save many draft players' public replays, to analyse again and again.",
    )
    parser.add_argument("--players", type=int, default=40, help="how many to have (default: 40)")
    parser.add_argument("--format", default="gen9draft", help="the format to look for players in")
    parser.add_argument("--cache", type=Path, default=CACHE, help="replay cache file")
    return parser.parse_args(argv)


if __name__ == "__main__":
    raise SystemExit(main())
