"""Run a query someone else wrote, over our graph and nothing else."""

from __future__ import annotations

from collections.abc import Iterator
from typing import Any

from rdflib import Graph
from rdflib.plugins.sparql.algebra import translateQuery
from rdflib.plugins.sparql.parser import parseQuery
from rdflib.query import Result


class RemoteQueryError(ValueError):
    """The query asks for data from outside the graph."""


def query_local(graph: Graph, query: str) -> Result:
    """Run `query`, refusing it before evaluation if it would make this server fetch anything.

    RDFLib sends a request to any address named in `SERVICE <url>`, and `FROM <url>` makes it load
    a URL or a local file when the graph is a dataset. Either would let whoever wrote the query
    reach addresses only this server can.
    """
    parsed = parseQuery(query)
    # Check the raw parse, not the prepared query: RDFLib drops nested EXISTS from the places a
    # walk of the prepared query can see, but still runs them.
    for part in _parts(parsed):
        # Not .get(): RDFLib's own version of it returns the key when it's missing.
        if "datasetClause" in part and part["datasetClause"]:  # noqa: RUF019
            raise RemoteQueryError("FROM isn't supported: queries run over the Pokémon graph only")
        if getattr(part, "name", None) == "ServiceGraphPattern":
            raise RemoteQueryError(
                "SERVICE isn't supported: queries run over the Pokémon graph only"
            )
    # Graph.query() lets a query use the graph's own prefixes undeclared, so keep that.
    return graph.query(translateQuery(parsed, initNs=dict(graph.namespaces())))


def _parts(node: Any) -> Iterator[dict[str, Any]]:
    """Every node of a parsed query, however deeply nested (subqueries, FILTER EXISTS...)."""
    if isinstance(node, dict):
        yield node
        for child in node.values():
            yield from _parts(child)
    elif isinstance(node, list | tuple | set) or type(node).__name__ == "ParseResults":
        for child in node:
            yield from _parts(child)
