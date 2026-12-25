"""Downloads one player's public draft replays and draws their history.

    uv run python -m wcd_api.replays Run2344
    uv run python -m wcd_api.replays Run2344 --format gen9draft --since 2026-08-01

Writes the graphs and `summary.md` to `data/replays/<player>/`, and keeps the replays in the shared
cache (`cache.py`), so a second run downloads only new ones. Git ignores both: they name real
players (ADR 0013).
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from datetime import date
from pathlib import Path

import httpx

from wcd_api.replays.cache import CACHE, DATA, ReplayCache
from wcd_api.replays.charts import draw_all
from wcd_api.replays.history import (
    PlayedBattle,
    event_outcomes,
    highlights,
    record,
    seen_by,
    team_letters,
)
from wcd_api.replays.showdown import Showdown, best_rating, is_draft
from wcd_api.replays.timeline import user_id


def main(argv: Sequence[str] | None = None, showdown: Showdown | None = None) -> int:
    args = _arguments(argv)
    showdown = showdown or Showdown()
    out: Path = args.out or DATA / user_id(args.player)
    formats: list[str] = args.format or []
    with ReplayCache(args.cache) as cache:
        try:
            ids = showdown.find(
                args.player,
                (lambda f: f in formats) if formats else is_draft,
                args.since,
                args.until,
            )
            print(f"{len(ids)} public replays found for {args.player}.")
            battles = []
            for replay_id in ids:
                replay = cache.replay(replay_id, showdown)
                if replay is None:
                    print(f"Skipped {replay_id}: no longer on Showdown.")
                    continue
                try:
                    battles.append(seen_by(args.player, replay))
                except ValueError as err:
                    print(f"Skipped {replay_id}: {err}.")
            if not battles:
                print("Nothing to draw.", file=sys.stderr)
                return 1
            opponents = sorted({b.opponent for b in battles})
            ratings = {name: best_rating(cache.ladders(name, showdown)) for name in opponents}
        except httpx.HTTPError as err:
            print(f"Couldn't reach Showdown: {err}", file=sys.stderr)
            return 1

    battles.sort(key=lambda b: b.played)  # stable, so a day's battles stay in upload order
    player = battles[-1].timeline.players[battles[-1].side]  # as they write it themselves
    for path in draw_all(player, battles, ratings, out):
        print(path)
    summary = out / "summary.md"
    summary.write_text(_summary(player, battles), encoding="utf-8")
    print(summary)
    print(f"{player}: {len(battles)} battles, {record(battles)}.")
    return 0


def _arguments(argv: Sequence[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        prog="python -m wcd_api.replays",
        description="Graph a Showdown player's public draft replays.",
    )
    parser.add_argument("player", type=_player, help="Showdown username")
    parser.add_argument(
        "--format",
        action="append",
        help="a format id such as gen9draft; repeat for more (default: every draft format)",
    )
    parser.add_argument("--since", type=date.fromisoformat, default=date.min, help="YYYY-MM-DD")
    parser.add_argument("--until", type=date.fromisoformat, default=date.max, help="YYYY-MM-DD")
    parser.add_argument("--out", type=Path, help="folder to write to")
    parser.add_argument("--cache", type=Path, default=CACHE, help="replay cache file")
    return parser.parse_args(argv)


def _player(name: str) -> str:
    if not user_id(name):
        raise argparse.ArgumentTypeError("a username needs at least one letter or number")
    return name


def _summary(player: str, battles: Sequence[PlayedBattle]) -> str:
    letters = team_letters(battles)
    lines = [f"# {player}: {len(battles)} public replays, {record(battles)}", ""]
    lines += ["| Event | Games | Won |", "| --- | --- | --- |"]
    for o in event_outcomes(battles):
        share = f" ({100 * o.wins / o.battles:.0f}%)" if o.battles else ""
        lines.append(f"| {o.event} | {o.battles} | {o.wins}{share} |")
    lines += ["", "| Team | Format | Record | The six brought |", "| --- | --- | --- | --- |"]
    for letter in dict.fromkeys(letters):
        same = [b for b, its in zip(battles, letters, strict=True) if its == letter]
        lines.append(
            f"| {letter} | {same[0].format} | {record(same)} | {', '.join(same[0].team)} |"
        )
    lines += ["", "Matches drawn on their own:", ""]
    lines += [
        f"- {name}: https://replay.pokemonshowdown.com/{b.id}"
        for name, b in highlights(battles).items()
    ]
    return "\n".join(lines) + "\n"


if __name__ == "__main__":
    raise SystemExit(main())
