"""The stores that answer who is asking (`membership.py`), and the database every store shares.
Apart from any routes, so all of them can depend on both."""

from __future__ import annotations

import os
from functools import lru_cache
from typing import Annotated

from fastapi import Depends
from sqlalchemy import Engine, create_engine

from wcd_api.access.store import AccessStore
from wcd_api.db import bring_up_to_date
from wcd_api.season.format import shipped_format
from wcd_api.season.store import SeasonStore

DEFAULT_DATABASE_URL = "sqlite:///wcd.sqlite3"


@lru_cache(maxsize=1)
def get_engine() -> Engine:
    """The API's database, brought up to date before anything reads it."""
    engine = create_engine(os.environ.get("WCD_DATABASE_URL", DEFAULT_DATABASE_URL))
    bring_up_to_date(engine)
    return engine


@lru_cache(maxsize=1)
def get_store() -> AccessStore:
    id_key = os.environ.get("WCD_ID_KEY")
    if not id_key:
        raise RuntimeError("Set WCD_ID_KEY, the key that scrambles Discord IDs (deploy/README.md).")
    return AccessStore(get_engine(), id_key=id_key)


@lru_cache(maxsize=1)
def get_seasons() -> SeasonStore:
    return SeasonStore(get_engine(), shipped_format())


Store = Annotated[AccessStore, Depends(get_store)]
Seasons = Annotated[SeasonStore, Depends(get_seasons)]
