"""A tiny hand-written slice of the Showdown export, so tests don't need Node."""

DEX = {
    "format": {
        "id": "gen9-singles-6v6",
        "name": "[Gen 9] 6v6 Singles",
        "gameType": "singles",
        "teamSize": 6,
    },
    "gen": 9,
    "types": [
        {"id": "fire", "name": "Fire", "effectiveness": {"Fire": 0.5, "Grass": 2, "Water": 0.5}},
        {"id": "grass", "name": "Grass", "effectiveness": {"Fire": 0.5, "Grass": 0.5, "Water": 2}},
        {"id": "water", "name": "Water", "effectiveness": {"Fire": 2, "Grass": 0.5, "Water": 0.5}},
        {"id": "normal", "name": "Normal", "effectiveness": {"Ghost": 0}},
        {"id": "ghost", "name": "Ghost", "effectiveness": {"Normal": 0}},
    ],
    "species": [
        {
            "id": "charmander",
            "name": "Charmander",
            "num": 4,
            "types": ["Fire"],
            "baseStats": {"hp": 39, "atk": 52, "def": 43, "spa": 60, "spd": 50, "spe": 65},
            "abilities": ["Blaze", "Solar Power"],
            "evos": ["Charmeleon"],
            "prevo": None,
            "tier": "LC",
        },
        {
            "id": "charmeleon",
            "name": "Charmeleon",
            "num": 5,
            "types": ["Fire"],
            "baseStats": {"hp": 58, "atk": 64, "def": 58, "spa": 80, "spd": 65, "spe": 80},
            "abilities": ["Blaze", "Solar Power"],
            "evos": [],
            "prevo": "Charmander",
            "tier": "NFE",
        },
    ],
}
