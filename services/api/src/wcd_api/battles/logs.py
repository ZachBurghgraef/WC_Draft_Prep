"""Taking people out of a Battle's logs before they're saved (ADR 0013).

Players become p1 and p2, and chat, joins and server messages go. The site fills in names from the
Coach Slots. Pokémon nicknames stay: they're how a log tells the Pokémon apart.
"""

from __future__ import annotations

import json
import re
import zlib
from dataclasses import dataclass

# Everything about people or the room, not the battle.
NOT_THE_BATTLE = {
    *("c", "c:", "chat", "j", "J", "join", "l", "L", "leave", "n", "N", "name", "b", "B"),
    *("raw", "html", "uhtml", "uhtmlchange", "inactive", "inactiveoff", "error", "bigerror"),
    *("title", "init", "deinit", "pm", "popup", "unlink", "hidelines", "notify", "queryresponse"),
}


@dataclass(frozen=True)
class SavedLogs:
    spectator_view: str
    full_log: str | None = None  # an imported replay only has the Spectator View
    input_log: str | None = None


def player_names(log: str) -> dict[str, str]:
    """The players' Showdown names, each to "p1" or "p2". Someone can change theirs mid-battle."""
    names: dict[str, str] = {}
    for line in log.split("\n"):
        match line.split("|"):
            case ["", "player", ("p1" | "p2") as side, name, *_] if name:
                names[name] = side
    return names


def without_people(log: str) -> str:
    """A Spectator View or Full Log with the players' names and everything said taken out."""
    names = player_names(log)
    kept = []
    for line in log.split("\n"):
        parts = line.split("|")
        if len(parts) == 1:  # a blank line, or text someone's client would print as chat
            continue
        kind = parts[1]
        if kind in NOT_THE_BATTLE or (kind == "" and any(parts[2:])):  # "||Ash is ready."
            continue
        if kind == "player":
            side = parts[2] if len(parts) > 2 else ""
            line = f"|player|{side}|{side}|" if len(parts) > 3 and parts[3] else line
        elif kind == "win":
            line = f"|win|{names.get(parts[2], '')}"
        elif kind in ("-message", "message"):  # "Ash forfeited."
            for name, side in names.items():
                if line.startswith(f"|{kind}|{name} "):
                    line = f"|{kind}|{side} " + line.removeprefix(f"|{kind}|{name} ")
        elif kind.startswith("-side"):  # "p1: Ash"
            line = re.sub(r"^(\|[^|]*\|(p[12])): [^|]*", r"\1: \2", line)
        kept.append(line)
    return "\n".join(kept)


def input_without_people(log: str) -> str:
    """An input log the simulator can still play back: the same seed, teams and choices."""
    kept = []
    for line in log.split("\n"):
        command, _, rest = line.partition(" ")
        if command == ">player":
            side, _, options = rest.partition(" ")
            player = json.loads(options)
            kept.append(f">player {side} " + json.dumps({"name": side, "team": player.get("team")}))
        elif command not in (">chat", ">chat-inputlogonly"):
            kept.append(line)
    return "\n".join(kept)


def pack(log: str | None) -> bytes | None:
    return None if log is None else zlib.compress(log.encode(), 9)


def unpack(packed: bytes | None) -> str | None:
    return None if packed is None else zlib.decompress(packed).decode()
