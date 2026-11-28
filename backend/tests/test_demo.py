from fastapi.testclient import TestClient


def test_demo_run_is_valid(client: TestClient) -> None:
    r = client.get("/demo")
    assert r.status_code == 200
    body = r.json()
    assert body["run_id"] == "demo" and len(body["results"]) >= 10
    assert body["metrics"]["overall_score"] is not None
    assert "AIza" not in r.text and "AQ." not in r.text
