"""A made-up format for Season and Draft tests: 40 Pokémon called Mon 0 to Mon 39, plus a few with
a job. The default Tier List prices them all except Unpriced, and bans Koraidon. Star costs more as
a Tera Captain, and Mon 5 can't be one."""

from __future__ import annotations

from typing import Any

from wcd_api.season.format import DefaultTierList


def _species(name: str, num: int, tier: str = "OU") -> dict[str, Any]:
    return {"id": name.lower().replace(" ", ""), "name": name, "num": num, "tier": tier}


DRAFT_DEX: dict[str, Any] = {
    "format": {"id": "gen9-singles-6v6", "name": "[Gen 9] 6v6 Singles"},
    "species": [
        *(_species(f"Mon {i}", 100 + i) for i in range(40)),
        _species("Star", 1),
        _species("Koraidon", 2),
        _species("Unpriced", 3),
        _species("Glitch", 4, tier="Illegal"),
    ],
}

_POINTS = {**{f"mon{i}": 1 for i in range(40)}, "star": 19, "retiredmon": 5}
DEFAULT_TIER_LIST = DefaultTierList(
    source="Test snapshot",
    points=_POINTS,
    tera_points={**{k: v for k, v in _POINTS.items() if k != "mon5"}, "star": 22},
    banned=frozenset({"koraidon"}),
)
