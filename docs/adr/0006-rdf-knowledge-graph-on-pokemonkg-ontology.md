# Knowledge graph in RDF, reusing the pokemonkg.org ontology

Pokémon facts are modelled as RDF triples (for example type super-effective-against type, species evolves-to species) and queried with SPARQL, because Zach wants hands-on experience with knowledge graphs and ontologies specifically. We reuse `https://pokemonkg.org/ontology#` where it has a term and add our own `wcd:` terms for what it lacks (type matchups, draft data). The graph is embedded in the Python API (pyoxigraph), not a separate database.

## Considered Options

- A property graph (Neo4j and Cypher): popular for Pokémon demos, but doesn't teach triples and ontologies.
- The LinkML Pokémon model: kept as a reference if we want schema-driven code generation later.
