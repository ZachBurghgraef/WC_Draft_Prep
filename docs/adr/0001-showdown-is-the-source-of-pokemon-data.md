# Pokémon Showdown is the single source of Pokémon data

All game data and mechanics come from Showdown's published packages (`@pkmn/*`, `@smogon/calc`, `pokemon-showdown`); nothing is hand-copied into the repo. The Python side gets data from a JSON export of those packages, so a package bump updates the site, the knowledge graph and the battle server together.
