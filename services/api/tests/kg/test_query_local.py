"""Queries come from users, so they must not make the server send requests or read files."""

from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer
from threading import Thread

import pytest
from fixtures_dex import DEX
from rdflib import Dataset, Graph

from wcd_api import main
from wcd_api.kg import build_graph
from wcd_api.kg.query import RemoteQueryError, query_local
from wcd_api.refusals import Refused, status_of


class Listener:
    """A local web server standing in for an address only our server can reach."""

    def __init__(self) -> None:
        self.requests: list[str] = []
        requests = self.requests

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self) -> None:
                requests.append(self.path)
                self.send_error(500)

            do_POST = do_GET

            def log_message(self, format: str, *args: object) -> None:
                pass

        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.url = f"http://127.0.0.1:{self.server.server_port}/private"


@pytest.fixture
def listener() -> Iterator[Listener]:
    listener = Listener()
    Thread(target=listener.server.serve_forever, daemon=True).start()
    yield listener
    listener.server.shutdown()
    listener.server.server_close()


REMOTE_QUERIES = {
    "service": "SELECT * WHERE { SERVICE <URL> { ?s ?p ?o } }",
    "silent": "SELECT * WHERE { SERVICE SILENT <URL> { ?s ?p ?o } }",
    "variable": "SELECT * WHERE { VALUES ?u { <URL> } SERVICE ?u { ?s ?p ?o } }",
    "optional": "SELECT * WHERE { ?s ?p ?o OPTIONAL { SERVICE <URL> { ?s ?p ?x } } }",
    "union": "SELECT * WHERE { { ?s ?p ?o } UNION { SERVICE <URL> { ?s ?p ?o } } }",
    "minus": "SELECT * WHERE { ?s ?p ?o MINUS { SERVICE <URL> { ?s ?p ?o } } }",
    "subquery": "SELECT * WHERE { { SELECT ?s WHERE { SERVICE <URL> { ?s ?p ?o } } } }",
    "exists": "SELECT * WHERE { ?s ?p ?o FILTER EXISTS { SERVICE <URL> { ?s ?p ?o } } }",
    "nested exists": (
        "SELECT * WHERE { ?s ?p ?o FILTER EXISTS { ?s ?p ?o "
        "FILTER NOT EXISTS { SERVICE <URL> { ?s ?p ?o } } } }"
    ),
    "not exists in or": (
        "SELECT * WHERE { ?s ?p ?o FILTER (false || NOT EXISTS { SERVICE <URL> { ?s ?p ?o } }) }"
    ),
    "bind": "SELECT * WHERE { ?s ?p ?o BIND(EXISTS { SERVICE <URL> { ?s ?p ?o } } AS ?b) }",
    "select expression": (
        "SELECT (EXISTS { SERVICE <URL> { ?s ?p ?o } } AS ?b) WHERE { ?s ?p ?o }"
    ),
    "order by": "SELECT * WHERE { ?s ?p ?o } ORDER BY (EXISTS { SERVICE <URL> { ?s ?p ?o } })",
    "having": (
        "SELECT ?s WHERE { ?s ?p ?o } GROUP BY ?s HAVING (EXISTS { SERVICE <URL> { ?s ?p ?o } })"
    ),
    "from": "SELECT * FROM <URL> WHERE { ?s ?p ?o }",
    "from named": "SELECT * FROM NAMED <URL> WHERE { GRAPH ?g { ?s ?p ?o } }",
}


@pytest.mark.parametrize("query", REMOTE_QUERIES.values(), ids=REMOTE_QUERIES.keys())
@pytest.mark.parametrize("graph", [build_graph(DEX), Dataset()], ids=["graph", "dataset"])
def test_remote_queries_are_refused_and_send_nothing(
    graph: Graph, query: str, listener: Listener
) -> None:
    keyword = "FROM" if " FROM " in query else "SERVICE"
    with pytest.raises(RemoteQueryError, match=keyword):
        list(query_local(graph, query.replace("URL", listener.url)))
    assert listener.requests == []


def test_the_word_service_in_a_string_is_fine() -> None:
    query = 'SELECT ?x WHERE { BIND("SERVICE <http://example.com> FROM" AS ?x) }'
    assert len(list(query_local(build_graph(DEX), query))) == 1


def test_the_graphs_own_prefixes_work_undeclared() -> None:
    query = "SELECT ?s WHERE { ?s a poke:Species }"
    graph = build_graph(DEX)
    assert len(list(query_local(graph, query))) == len(list(graph.query(query))) > 0


def test_the_api_answers_400(monkeypatch: pytest.MonkeyPatch, listener: Listener) -> None:
    monkeypatch.setattr(main, "graph", lambda: build_graph(DEX))
    query = REMOTE_QUERIES["service"].replace("URL", listener.url)
    with pytest.raises(Refused) as refused:
        main.sparql(main.SparqlRequest(query=query))
    assert status_of(refused.value.code) == 400
    assert "SERVICE isn't supported" in str(refused.value)
    assert listener.requests == []
