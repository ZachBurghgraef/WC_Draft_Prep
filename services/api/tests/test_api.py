import pytest
from access_fixtures import League
from fastapi.testclient import TestClient
from fixtures_dex import DEX

from wcd_api import main
from wcd_api.kg import build_graph


def client(monkeypatch: pytest.MonkeyPatch, league: League) -> TestClient:
    """A signed-in client: everything but /health needs a session (ADR 0007)."""
    main.graph.cache_clear()
    monkeypatch.setattr(main, "load_dex", lambda: DEX)
    monkeypatch.setattr(main, "graph", lambda: build_graph(DEX))
    return TestClient(main.app, headers=league.admin())


def test_health(monkeypatch: pytest.MonkeyPatch, league: League) -> None:
    assert client(monkeypatch, league).get("/health").json() == {"status": "ok"}


def test_unknown_job_kind_is_rejected(monkeypatch: pytest.MonkeyPatch, league: League) -> None:
    r = client(monkeypatch, league).post("/jobs", json={"kind": "nope"})
    assert (r.status_code, r.json()["detail"]["code"]) == (400, "unknown-job-kind")


@pytest.mark.parametrize("query", ["not sparql", "ASK { ?s ?p ?o }"])
def test_a_query_we_cannot_answer_is_refused(
    monkeypatch: pytest.MonkeyPatch, league: League, query: str
) -> None:
    r = client(monkeypatch, league).post("/kg/sparql", json={"query": query})
    assert (r.status_code, r.json()["detail"]["code"]) == (400, "bad-query")


def test_sparql_select(monkeypatch: pytest.MonkeyPatch, league: League) -> None:
    q = "SELECT ?s WHERE { ?s <https://pokemonkg.org/ontology#evolvesTo> ?o }"
    rows = client(monkeypatch, league).post("/kg/sparql", json={"query": q}).json()
    assert rows == [{"s": "https://wc-draft-league.example/id/species/charmander"}]


def test_cors_origins_default_to_local_dev_server() -> None:
    assert main.cors_origins(main.DEFAULT_CORS_ORIGINS) == ["http://localhost:3000"]


def test_cors_origins_are_comma_separated() -> None:
    origins = main.cors_origins(" https://wcd.vercel.app, http://localhost:3000 ,")
    assert origins == ["https://wcd.vercel.app", "http://localhost:3000"]
