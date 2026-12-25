"""Draws a player's history. Takes battles, writes PNGs; all the reading is done by then."""

from __future__ import annotations

from collections.abc import Mapping, Sequence
from itertools import groupby
from pathlib import Path
from typing import Any

import matplotlib as mpl
from matplotlib.axes import Axes
from matplotlib.figure import Figure
from matplotlib.lines import Line2D
from matplotlib.patches import Patch

from wcd_api.replays.history import (
    PlayedBattle,
    Result,
    highlights,
    median_lead,
    record,
    team_letters,
)
from wcd_api.replays.timeline import Event, other

GREEN, RED, BLUE, ORANGE = "#1a7f4b", "#c0392b", "#2c6fbb", "#d9822b"
GREY, BAND = "#6b7079", "#eef1f5"
RESULT_COLOURS: dict[Result, str] = {"W": GREEN, "L": RED, "T": GREY}
RESULT_WORDS: dict[Result, str] = {"W": "won", "L": "lost", "T": "tied"}
FORMAT_MARKERS = "osD^vP"  # then X for every other format
STYLE: dict[Any, Any] = {
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.titlelocation": "left",
    "legend.frameon": False,
    "savefig.dpi": 150,
    "text.parse_math": False,  # a $ in a username is just a $
}
COLUMNS = 5
PER_PAGE = 60  # battles in one "every match" image


def draw_all(
    player: str, battles: Sequence[PlayedBattle], ratings: Mapping[str, int | None], out: Path
) -> list[Path]:
    """Every graph this player has the battles for. `battles` are oldest first and not empty;
    `ratings` are by opponent."""
    letters = team_letters(battles)
    figures = {"01-season-overview": season_overview(player, battles, letters, ratings)}
    for start in range(0, len(battles), PER_PAGE):
        page = f"-{start // PER_PAGE + 1}" if start else ""
        shown = slice(start, start + PER_PAGE)
        figures[f"02-every-match{page}"] = every_match(player, battles[shown], letters[shown])
    for name, battle in highlights(battles).items():
        figures[f"03-match-{name}"] = one_match(player, battle)
    figures["04-lead-by-turn"] = lead_by_turn(battles)

    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("0[1-4]-*.png"):  # from an earlier run that had other battles
        old.unlink()
    paths = []
    for name, figure in figures.items():
        paths.append(out / f"{name}.png")
        with mpl.rc_context(STYLE):
            figure.savefig(paths[-1])
    return paths


@mpl.rc_context(STYLE)
def season_overview(
    player: str,
    battles: Sequence[PlayedBattle],
    letters: Sequence[str],
    ratings: Mapping[str, int | None],
) -> Figure:
    fig = Figure(figsize=(11, 6.4))
    top, bottom = fig.subplots(2, 1, sharex=True, height_ratios=[1, 1.2])
    numbers = range(1, len(battles) + 1)
    wins = [sum(b.result == "W" for b in battles[:n]) for n in numbers]
    top.plot(numbers, [100 * w / n for w, n in zip(wins, numbers, strict=True)], color=BLUE, lw=2)
    top.axhline(50, color=GREY, lw=0.8, ls="--")
    top.set(ylabel="Cumulative win %", ylim=(0, 105))
    games = "game" if len(battles) == 1 else "games"
    top.set_title(
        f"{player}: {len(battles)} public {games}, {_months(battles)} ({record(battles)})",
        fontweight="bold",
    )

    formats = list(dict.fromkeys(b.format for b in battles))
    markers = {
        f: FORMAT_MARKERS[i] if i < len(FORMAT_MARKERS) else "X" for i, f in enumerate(formats)
    }
    unrated = 0
    for n, b in zip(numbers, battles, strict=True):
        rating = ratings.get(b.opponent)
        if rating is None:
            unrated += 1
            continue
        colour = RESULT_COLOURS[b.result]
        bottom.scatter(
            n,
            rating,
            marker=markers[b.format],
            s=50,
            zorder=3,
            edgecolors=colour,
            facecolors=colour if b.result == "W" else "white",
            linewidths=1.8,
        )
    bottom.set_ylabel("Opponent's best ladder rating\n(today, 20+ games)")
    bottom.margins(y=0.12)

    game = 1
    for i, (letter, same_team) in enumerate(groupby(letters)):
        length = len(list(same_team))
        if i % 2:
            for ax in (top, bottom):
                ax.axvspan(game - 0.5, game + length - 0.5, color=BAND, zorder=0, lw=0)
        if len(battles) <= PER_PAGE:  # any more and the letters run into each other
            bottom.text(
                game + (length - 1) / 2,
                0.015,
                letter,
                transform=bottom.get_xaxis_transform(),
                ha="center",
                color=GREY,
                fontsize=8,
            )
        game += length

    ticks = range(1, len(battles) + 1, max(1, -(-len(battles) // 10)))
    bottom.set_xticks(list(ticks), [f"{battles[t - 1].played:%m-%d}" for t in ticks])
    bottom.set_xlabel("Game (date, MM-DD). Shaded bands and letters = the same six Pokémon reused")
    keys = [_dot("Win", GREEN, filled=True), _dot("Loss (hollow)", RED)]
    if any(b.result == "T" for b in battles):
        keys.append(_dot("Tie (hollow)", GREY))
    keys += [_dot(f, GREY, filled=True, marker=markers[f]) for f in formats]
    bottom.legend(
        handles=keys, loc="lower left", bbox_to_anchor=(0, 1.0), ncol=min(len(keys), 5), fontsize=9
    )
    if unrated:
        note = f"Not shown: {unrated} against opponents with no rating from 20 or more games."
        fig.text(0.01, 0.008, note, fontsize=8, color=GREY)
    fig.tight_layout(rect=(0, 0.02, 1, 1))
    return fig


@mpl.rc_context(STYLE)
def every_match(player: str, battles: Sequence[PlayedBattle], letters: Sequence[str]) -> Figure:
    rows = -(-len(battles) // COLUMNS)
    height = 2.05 * rows + 1.1
    fig = Figure(figsize=(14, height))
    axes = fig.subplots(rows, COLUMNS, sharey=True, squeeze=False)
    for ax in axes.flat[len(battles) :]:
        ax.axis("off")
    for ax, b, letter in zip(axes.flat, battles, letters, strict=False):
        _lead_strip(ax, b, letter)
    fig.suptitle(
        f"Every match, turn by turn: {player}'s total team HP minus the opponent's "
        "(percentage points of a full team)",
        x=0.01,
        ha="left",
        fontweight="bold",
    )
    fig.legend(
        handles=[
            Patch(color=GREEN, alpha=0.35, label=f"{player} ahead"),
            Patch(color=RED, alpha=0.35, label="Opponent ahead"),
            _dot(f"KO by {player}", GREEN, filled=True, marker="v"),
            _dot(f"KO on {player}", RED, filled=True, marker="^"),
            Line2D([], [], color=BLUE, ls=":", label=f"{player} Tera"),
            Line2D([], [], color=ORANGE, ls=":", label="Opponent Tera"),
        ],
        loc="lower right",
        ncol=6,
        fontsize=8.5,
    )
    fig.tight_layout(rect=(0, 0.4 / height, 1, 1 - 0.15 / height))
    return fig


def _lead_strip(ax: Axes, b: PlayedBattle, letter: str) -> None:
    turns = [at for at, _ in b.leads()]
    leads = [lead for _, lead in b.leads()]
    ahead, behind = [d >= 0 for d in leads], [d < 0 for d in leads]
    ax.fill_between(turns, leads, 0, where=ahead, color=GREEN, alpha=0.35, step="post", lw=0)
    ax.fill_between(turns, leads, 0, where=behind, color=RED, alpha=0.35, step="post", lw=0)
    ax.step(turns, leads, where="post", color="#333", lw=0.8)
    for e in b.timeline.events:
        mine = e.side == b.side
        if e.kind == "faint":
            y, marker, colour = (-95, "^", RED) if mine else (95, "v", GREEN)
            ax.plot(e.at, y, marker=marker, color=colour, ms=4)
        elif e.kind == "tera":
            ax.axvline(e.at, color=BLUE if mine else ORANGE, lw=1, ls=":")
    ax.axhline(0, color=GREY, lw=0.6)
    ax.set(ylim=(-110, 110), yticks=[-100, 0, 100])
    ax.set_title(
        f"{b.played:%m-%d} {b.result} vs {b.opponent[:14]} ({letter})",
        fontsize=8.5,
        color=RESULT_COLOURS[b.result],
    )
    ax.tick_params(labelsize=7)


@mpl.rc_context(STYLE)
def one_match(player: str, b: PlayedBattle) -> Figure:
    fig = Figure(figsize=(11, 5.8))
    top, bottom = fig.subplots(2, 1, sharex=True, height_ratios=[2, 1])
    turns = [p.at for p in b.timeline.points]
    names = {b.side: player, other(b.side): b.opponent}
    colours = {b.side: BLUE, other(b.side): ORANGE}
    for side, colour in colours.items():
        hp = [p.hp[side] for p in b.timeline.points]
        left = [p.left[side] for p in b.timeline.points]
        top.step(turns, hp, where="post", color=colour, lw=2)
        bottom.step(turns, left, where="post", color=colour, lw=2)

    # What each side did, in its own colour: the player's along the top, the opponent's below.
    row = {b.side: 0, other(b.side): 0}
    for e in b.timeline.events:
        actor = other(e.side) if e.kind == "faint" else e.side
        lane = row[actor] % 4
        row[actor] += 1
        top.axvline(e.at, color=colours[actor], lw=0.6, alpha=0.5)
        top.annotate(
            _what_happened(e),
            (e.at, 135 - 7 * lane if actor == b.side else -10 - 7 * lane),
            xytext=(3, 0),
            textcoords="offset points",
            fontsize=7.5,
            color="#333",
            va="center",
        )
    top.set(ylim=(-36, 142), yticks=range(0, 101, 20), ylabel="Team HP left (%)")
    bottom.set(
        ylim=(-0.3, max(b.timeline.points[0].left.values()) + 0.5),
        ylabel="Pokémon left",
        xlabel="Turn",
    )
    top.set_title(
        f"{b.played}: {player} vs {b.opponent} ({b.format}), {RESULT_WORDS[b.result]} in "
        f"{b.timeline.turns} turns" + (" (forfeit)" if b.timeline.forfeit else ""),
        fontweight="bold",
        pad=24,
    )
    top.legend(
        handles=[Line2D([], [], color=c, lw=2, label=names[s]) for s, c in colours.items()],
        loc="lower left",
        bbox_to_anchor=(0, 0.985),
        ncol=2,
        fontsize=9,
    )
    note = (
        f"Labels along the top are what {player} did, along the bottom what the opponent did. "
        "'KOs X' names the Pokémon knocked out."
    )
    fig.text(0.01, 0.008, note, fontsize=8, color=GREY)
    fig.tight_layout(rect=(0, 0.03, 1, 1))
    return fig


def _what_happened(e: Event) -> str:
    return {"faint": "KOs ", "tera": "Tera ", "mega": "Mega "}.get(e.kind, "") + e.label


@mpl.rc_context(STYLE)
def lead_by_turn(battles: Sequence[PlayedBattle], turns: int = 40, fewest: int = 5) -> Figure:
    fig = Figure(figsize=(11, 3.8))
    ax = fig.subplots()
    groups: tuple[tuple[Result, str, str], ...] = (("W", "wins", "-"), ("L", "losses", "--"))
    for result, name, dashes in groups:
        group = [b for b in battles if b.result == result]
        colour = RESULT_COLOURS[result]
        for b in group:
            at, lead = zip(*b.leads(), strict=True)
            ax.step(at, lead, where="post", color=colour, alpha=0.18, lw=0.8)
        medians = median_lead(group, turns, fewest)
        if medians:
            label = f"Median of {name} ({len(group)})"
            ax.plot(range(len(medians)), medians, color=colour, lw=2.5, ls=dashes, label=label)
    ax.axhline(0, color=GREY, lw=0.6)
    ax.set(xlim=(0, turns), xlabel="Turn", ylabel="HP lead (points)")
    ax.set_title(
        f"How fast games separate: HP lead by turn, wins vs losses (first {turns} turns)",
        fontweight="bold",
    )
    if ax.get_legend_handles_labels()[0]:
        ax.legend(loc="lower left")
    note = f"Thin lines are single games. A median stops when fewer than {fewest} games are left."
    fig.text(0.01, 0.012, note, fontsize=8, color=GREY)
    fig.tight_layout(rect=(0, 0.04, 1, 1))
    return fig


def _dot(label: str, colour: str, filled: bool = False, marker: str = "o") -> Line2D:
    face = colour if filled else "white"
    return Line2D(
        [], [], color=colour, marker=marker, ls="", mfc=face, mew=1.5, ms=6.5, label=label
    )


def _months(battles: Sequence[PlayedBattle]) -> str:
    first, last = battles[0].played, battles[-1].played
    if (first.year, first.month) == (last.year, last.month):
        return f"{last:%b %Y}"
    return f"{first:%b}{'' if first.year == last.year else f' {first.year}'} to {last:%b %Y}"
