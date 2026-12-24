"""The game format a Season plays, read from the website's Showdown export (ADR 0001).

The API's counterpart of `GameFormat` in apps/web: code here takes a `FormatData` and never picks a
generation itself.
"""

from __future__ import annotations

import json
import re
import unicodedata
from collections.abc import Mapping
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

from wcd_api.kg.build import load_dex

TIER_LISTS = Path(__file__).parent / "tier_lists"


def species_key(name: str) -> str:
    """Showdown's id for a Pokémon: lowercase letters and digits, accents dropped (Flabébé)."""
    return re.sub(r"[^a-z0-9]", "", unicodedata.normalize("NFKD", name).lower())


@dataclass(frozen=True)
class DefaultTierList:
    source: str
    points: Mapping[str, int]  # by species id
    tera_points: Mapping[str, int]  # what each costs as a Tera Captain; the rest can't be one
    banned: frozenset[str] = frozenset()


@dataclass(frozen=True)
class FormatData:
    id: str
    name: str
    species: Mapping[str, str]  # draftable species id -> name
    dex_number: Mapping[str, int]  # formes of one Pokémon share it (Species Clause)
    default_tier_list: DefaultTierList


def format_from_dex(dex: Mapping[str, Any], tier_list: DefaultTierList) -> FormatData:
    draftable = [s for s in dex["species"] if s["tier"] != "Illegal"]
    return FormatData(
        id=dex["format"]["id"],
        name=dex["format"]["name"],
        species={s["id"]: s["name"] for s in draftable},
        dex_number={s["id"]: s["num"] for s in draftable},
        default_tier_list=tier_list,
    )


def load_default_tier_list(format_id: str) -> DefaultTierList:
    """The point values a League's first Season starts from. Empty for a format without a snapshot;
    `wcd_api.dev.smogon_tier_list` makes one."""
    path = TIER_LISTS / f"{format_id}.json"
    if not path.exists():
        return DefaultTierList("", {}, {})
    data = json.loads(path.read_text())
    return DefaultTierList(
        data["source"], data["points"], data["tera_points"], frozenset(data["banned"])
    )


@lru_cache(maxsize=1)
def shipped_format() -> FormatData:
    dex = load_dex()
    return format_from_dex(dex, load_default_tier_list(dex["format"]["id"]))
