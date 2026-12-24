"""Turns the "Data" tab of a Smogon draft tour's spreadsheet into the default Tier List.

    curl -G -o data.csv "https://docs.google.com/spreadsheets/d/<sheet id>/gviz/tq" \\
        --data-urlencode "tqx=out:csv" --data-urlencode "sheet=Data"
    uv run python -m wcd_api.dev.smogon_tier_list data.csv "Smogon Autumn Seasonal 2026"

Links to the sheets are in the tour's sign-up thread on Smogon's draft forum. Only the Pokémon,
points and Tera Captain columns are read: the same tab also holds the players' names, which we don't
want.
"""

from __future__ import annotations

import csv
import json
import re
import sys
from pathlib import Path

from wcd_api.season.format import TIER_LISTS, shipped_format, species_key

BANNED = 99  # how the sheet marks a Pokémon nobody can draft
REGIONS = {"Alolan": "Alola", "Galarian": "Galar", "Hisuian": "Hisui", "Paldean": "Paldea"}
# Where the sheet's name isn't Showdown's.
RENAMED = {
    "Paldean Tauros": "Tauros-Paldea-Combat",
    "Paldean Tauros Blaze": "Tauros-Paldea-Blaze",
    "Paldean Tauros Aqua": "Tauros-Paldea-Aqua",
    "Tornadus-Incarnate": "Tornadus",
    "Thundurus-Incarnate": "Thundurus",
    "Landorus-Incarnate": "Landorus",
    "Enamorus-Incarnate": "Enamorus",
    "Lycanroc-Midday": "Lycanroc",
    "Urshifu-Single-Strike": "Urshifu",
    "Calyrex-Ice-Rider": "Calyrex-Ice",
    "Calyrex-Shadow-Rider": "Calyrex-Shadow",
}


def showdown_name(name: str) -> str:
    if name in RENAMED:
        return RENAMED[name]
    region = re.match(rf"({'|'.join(REGIONS)}) (.+)", name)
    return f"{region[2]}-{REGIONS[region[1]]}" if region else name


def main() -> int:
    source_file, source = sys.argv[1:]
    format_ = shipped_format()
    with Path(source_file).open(encoding="utf-8") as f:
        header, *rows = csv.reader(f)
    name_at, points_at, tera_at = (header.index(h) for h in ("Pokémon", "Pts.", "Ter."))
    points: dict[str, int] = {}
    tera_points: dict[str, int] = {}
    banned: list[str] = []
    unknown: list[str] = []
    for row in rows:
        name = row[name_at]
        key = species_key(showdown_name(name))
        if not name:
            continue
        if key not in format_.species or key in points or key in banned:
            unknown.append(name)
        elif int(row[points_at]) == BANNED:
            banned.append(key)
        else:
            points[key] = int(row[points_at])
            if row[tera_at]:  # blank: it can't be a Tera Captain
                tera_points[key] = int(row[tera_at])
    if unknown:
        print("Not in this format, or listed twice:", ", ".join(unknown), file=sys.stderr)
        return 1
    listed = {
        "source": source,
        "points": dict(sorted(points.items())),
        "tera_points": dict(sorted(tera_points.items())),
        "banned": sorted(banned),
    }
    TIER_LISTS.mkdir(exist_ok=True)
    (TIER_LISTS / f"{format_.id}.json").write_text(json.dumps(listed, indent=1) + "\n")
    unlisted = [n for k, n in format_.species.items() if k not in points and k not in banned]
    print(f"{len(points)} with points, {len(banned)} banned. Not in the sheet:")
    print(", ".join(unlisted))
    return 0


if __name__ == "__main__":
    sys.exit(main())
