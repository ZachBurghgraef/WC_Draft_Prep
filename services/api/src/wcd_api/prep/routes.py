"""HTTP routes for saved prep (M5) and sparring (M8). Skeleton: every one answers 501.

All of it is the signed-in Coach's own. There is no way to ask for someone else's, because an
opponent must never see a Set before the Match ends.

- `GET  /seasons/{id}/prep/{opponent}`                  Sets and the note for one matchup
- `PUT/DELETE /seasons/{id}/prep/{opponent}/sets/{species}`
- `PUT  /seasons/{id}/prep/{opponent}/note`
- `POST /seasons/{id}/sparring`                         the Team a CPU opponent would bring
"""

from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter
from pydantic import BaseModel, Field

from wcd_api.membership import InSeason
from wcd_api.not_built import NotBuiltYet

router = APIRouter()

Name = Annotated[str, Field(min_length=1, max_length=64)]
Stat = Annotated[str, Field(pattern=r"^(hp|atk|def|spa|spd|spe)$")]


class PokemonSet(BaseModel):
    """A Set, finished or not: only the moves are filled in when a Coach picks them from Pins."""

    moves: list[Name] = Field(default_factory=list, max_length=4)
    item: Name | None = None
    ability: Name | None = None
    nature: Name | None = None
    tera_type: Name | None = None
    evs: dict[Stat, Annotated[int, Field(ge=0, le=252)]] = Field(default_factory=dict)
    ivs: dict[Stat, Annotated[int, Field(ge=0, le=31)]] = Field(default_factory=dict)


class NoteBody(BaseModel):
    text: str = Field(max_length=20_000)


class PrepOut(BaseModel):
    sets: dict[str, PokemonSet]  # by species id
    note: str


class SparringRequest(BaseModel):
    opponent_slot_id: int | None = None  # this week's opponent if left out


class SparringPokemon(BaseModel):
    species_id: str
    set: PokemonSet


@router.get("/seasons/{season_id}/prep/{opponent_slot_id}")
def my_prep(season_id: int, opponent_slot_id: int, member: InSeason) -> PrepOut:
    raise NotBuiltYet("Saved prep", "M5")


@router.put("/seasons/{season_id}/prep/{opponent_slot_id}/sets/{species_id}", status_code=204)
def save_set(
    season_id: int, opponent_slot_id: int, species_id: str, body: PokemonSet, member: InSeason
) -> None:
    raise NotBuiltYet("Saved prep", "M5")


@router.delete("/seasons/{season_id}/prep/{opponent_slot_id}/sets/{species_id}", status_code=204)
def delete_set(season_id: int, opponent_slot_id: int, species_id: str, member: InSeason) -> None:
    raise NotBuiltYet("Saved prep", "M5")


@router.put("/seasons/{season_id}/prep/{opponent_slot_id}/note", status_code=204)
def save_note(season_id: int, opponent_slot_id: int, body: NoteBody, member: InSeason) -> None:
    raise NotBuiltYet("Saved prep", "M5")


@router.post("/seasons/{season_id}/sparring")
def sparring_team(season_id: int, body: SparringRequest, member: InSeason) -> list[SparringPokemon]:
    raise NotBuiltYet("CPU sparring", "M8")
