from fixtures_dex import DEX
from rdflib import RDF
from rdflib.query import ResultRow

from wcd_api.kg import build_graph
from wcd_api.kg.build import species_iri, type_iri
from wcd_api.kg.namespaces import POKE, WCD


def test_type_matchups_become_triples() -> None:
    g = build_graph(DEX)
    assert (type_iri("Fire"), WCD.superEffectiveAgainst, type_iri("Grass")) in g
    assert (type_iri("Fire"), WCD.notVeryEffectiveAgainst, type_iri("Water")) in g
    assert (type_iri("Normal"), WCD.noEffectOn, type_iri("Ghost")) in g


def test_evolution_and_typing() -> None:
    g = build_graph(DEX)
    charmander, charmeleon = species_iri("Charmander"), species_iri("Charmeleon")
    assert (charmander, RDF.type, POKE.Species) in g
    assert (charmander, POKE.evolvesTo, charmeleon) in g
    assert (charmeleon, POKE.evolvesFrom, charmander) in g
    assert (charmander, POKE.hasType, type_iri("Fire")) in g


def test_sparql_what_is_fire_weak_to() -> None:
    g = build_graph(DEX)
    rows = g.query(
        """
        SELECT ?attacker WHERE {
          ?attacker wcd:superEffectiveAgainst ?t .
          ?t rdfs:label "Fire" .
        }
        """,
        initNs={"wcd": WCD, "rdfs": "http://www.w3.org/2000/01/rdf-schema#"},
    )
    assert {str(r.attacker) for r in rows if isinstance(r, ResultRow)} == {str(type_iri("Water"))}
