# Recommender graph edges in Postgres, computed with NetworkX

The draft recommender reads one graph of Pokémon relationships: rule-based edges (`covers`, `resists`) from the type chart and observed edges (`draftedTogether`, `usedTogether`) from Smogon usage stats and past draft leagues, each tagged with source and a dated snapshot. We store these edges as rows in Postgres and load the ones a computation needs into NetworkX in the Python API for loops and paths. Postgres is already in the stack (ADR 0005) and handles dated, per-source rows well; NetworkX gives cycle and path algorithms without running a graph server, which a $0 single-VM setup can't spare.

This sits beside ADR 0006, not against it. The RDF knowledge graph stays the home of static Pokémon facts and SPARQL learning. The recommender's rule-based edges are derived from those same facts, so the two can't disagree, and observed edges live only in Postgres. Edge type names follow the `wcd:` namespace so they can be exported to RDF later.

## Considered Options

- A graph database (Neo4j or similar): another service to host and patch, and not needed at this size.
- Put observed edges in the RDF store too: dated, per-source edges need reification or RDF-star and are awkward to query for cycle scoring.
