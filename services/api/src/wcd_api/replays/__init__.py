"""One player's public Showdown replays, turned into timelines and graphs. Run by hand:

    uv run python -m wcd_api.replays <player>

- `showdown.py` downloads replays and ratings.
- `timeline.py` reads one log into HP, Pokémon left and events, turn by turn. It knows nothing about
  the player, the network or the charts, so other features can use it.
- `history.py` looks at the timelines from the player's side.
- `charts.py` draws the graphs. It needs matplotlib, which is a dev dependency: the deployed API
  doesn't have it.
"""
