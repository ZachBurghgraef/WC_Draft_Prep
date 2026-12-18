"""Vocabularies used by the knowledge graph.

We reuse the community Pokémon ontology from pokemonkg.org (classes like Species,
Type, Ability and the evolvesTo / hasType / mayHaveAbility properties) and add our
own `wcd:` terms for what it lacks, mainly type matchups and draft-league data.
"""

from rdflib import Namespace

# Community ontology: https://pokemonkg.org/ontology
POKE = Namespace("https://pokemonkg.org/ontology#")

# Instance data (one IRI per species / type / ability).
INST = Namespace("https://wc-draft-league.example/id/")

# Our extensions. The host is a placeholder until the site has a real domain.
WCD = Namespace("https://wc-draft-league.example/ontology#")
