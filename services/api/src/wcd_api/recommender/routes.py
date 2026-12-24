"""HTTP route for the Recommended Pick (M7). Skeleton: answers 501.

- `GET /seasons/{id}/recommended-pick`   for the signed-in Coach, in their own Pool's Draft
"""

from __future__ import annotations

from fastapi import APIRouter
from pydantic import BaseModel

from wcd_api.membership import InSeason
from wcd_api.not_built import NotBuiltYet

router = APIRouter()


class RecommendedPick(BaseModel):
    species_id: str
    points: int
    reason: str


@router.get("/seasons/{season_id}/recommended-pick")
def recommended_pick(season_id: int, member: InSeason) -> RecommendedPick | None:
    raise NotBuiltYet("The recommender", "M7")
