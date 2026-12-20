"""Build an RDF knowledge graph from the Showdown data export (data/dex.json).

The export is produced by `npm run export-dex` in apps/web, so Pokémon Showdown
stays the single source of truth and the graph is rebuilt whenever it updates.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from rdflib import RDF, RDFS, XSD, Graph, Literal, URIRef

from wcd_api.kg.namespaces import INST, POKE, WCD

DEFAULT_DEX_PATH = Path(__file__).resolve().parents[3] / "data" / "dex.json"

# Showdown effectiveness multiplier -> our matchup predicate.
MATCHUP_PREDICATES = {
    2: WCD.superEffectiveAgainst,
    0.5: WCD.notVeryEffectiveAgainst,
    0: WCD.noEffectOn,
}

STATS = {
    "hp": "baseHP",
    "atk": "baseAttack",
    "def": "baseDefense",
    "spa": "baseSpecialAttack",
    "spd": "baseSpecialDefense",
    "spe": "baseSpeed",
}


def _slug(name: str) -> str:
    return "".join(ch for ch in name.lower() if ch.isalnum())


def species_iri(name: str) -> URIRef:
    return INST[f"species/{_slug(name)}"]


def type_iri(name: str) -> URIRef:
    return INST[f"type/{_slug(name)}"]


def ability_iri(name: str) -> URIRef:
    return INST[f"ability/{_slug(name)}"]


def load_dex(path: Path = DEFAULT_DEX_PATH) -> dict[str, Any]:
    if not path.exists():
        raise FileNotFoundError(
            f"{path} not found. Run `npm run export-dex` in apps/web to generate it."
        )
    dex: dict[str, Any] = json.loads(path.read_text())
    return dex


def build_graph(dex: dict[str, Any]) -> Graph:
    g = Graph()
    g.bind("poke", POKE)
    g.bind("wcd", WCD)
    g.bind("inst", INST)

    for t in dex["types"]:
        node = type_iri(t["name"])
        g.add((node, RDF.type, POKE.Type))
        g.add((node, RDFS.label, Literal(t["name"])))

    # effectiveness[defending] = multiplier when this type attacks.
    for t in dex["types"]:
        for defending, mult in t["effectiveness"].items():
            pred = MATCHUP_PREDICATES.get(mult)
            if pred is not None:
                g.add((type_iri(t["name"]), pred, type_iri(defending)))

    for s in dex["species"]:
        node = species_iri(s["name"])
        g.add((node, RDF.type, POKE.Species))
        g.add((node, RDFS.label, Literal(s["name"])))
        g.add((node, WCD.nationalDexNumber, Literal(s["num"], datatype=XSD.integer)))
        if s.get("tier"):
            g.add((node, WCD.smogonTier, Literal(s["tier"])))
        for type_name in s["types"]:
            g.add((node, POKE.hasType, type_iri(type_name)))
        for ability in s["abilities"]:
            a = ability_iri(ability)
            g.add((a, RDF.type, POKE.Ability))
            g.add((a, RDFS.label, Literal(ability)))
            g.add((node, POKE.mayHaveAbility, a))
        for stat, value in s["baseStats"].items():
            g.add((node, WCD[STATS[stat]], Literal(value, datatype=XSD.integer)))
        for evo in s["evos"]:
            g.add((node, POKE.evolvesTo, species_iri(evo)))
            g.add((species_iri(evo), POKE.evolvesFrom, node))

    return g


if __name__ == "__main__":
    out = DEFAULT_DEX_PATH.with_name("pokemon.ttl")
    graph = build_graph(load_dex())
    graph.serialize(out, format="turtle")
    print(f"Wrote {len(graph)} triples to {out}")
