from conftest import as_user, lost_body, report_body

from app.services.matching import make_keywords, score


def kw(report: dict) -> dict:
    return {**report, "keywords": make_keywords(report["title"], report["description"])}


def test_keywords_normalised():
    # lowercase, diacritics stripped, stopwords ("the", "on", "found") dropped
    assert make_keywords("Thẻ Sinh Viên", "Found on the desk") == ["sinh", "vien", "desk"]


def test_score_full_match_and_partial():
    lost, found = kw(lost_body()), kw(report_body())
    s, matched = score(lost, found)
    assert set(matched) == {"category", "location", "color", "keyword"}
    assert 70 < s <= 100

    s2, matched2 = score(lost, kw(report_body(location="Library", color="Red", title="Casio", description="x")))
    assert "location" not in matched2 and "color" not in matched2
    assert s2 < s


def test_post_returns_suggested_match(client):
    client.post("/api/v1/reports", json=lost_body(), headers=as_user("alice"))
    r = client.post("/api/v1/reports", json=report_body(), headers=as_user("bob"))
    assert r.status_code == 201
    matches = r.json()["suggested_matches"]
    assert len(matches) == 1
    m = matches[0]
    assert m["type"] == "Lost" and m["similarity_score"] >= 50
    assert m["match_id"].startswith("rep_")  # {lost_id}_{found_id}


def test_no_match_when_category_differs_or_same_author(client):
    client.post("/api/v1/reports", json=lost_body(category="Keys"), headers=as_user("alice"))
    r = client.post("/api/v1/reports", json=report_body(), headers=as_user("bob"))
    assert r.json()["suggested_matches"] == []

    # same author never matches themselves
    r = client.post("/api/v1/reports", json=lost_body(), headers=as_user("bob"))
    assert r.json()["suggested_matches"] == []


def test_suggestions_endpoint(client):
    assert client.get("/api/v1/reports/suggestions", headers=as_user("alice")).json() == {"items": []}
    client.post("/api/v1/reports", json=lost_body(), headers=as_user("alice"))
    client.post("/api/v1/reports", json=report_body(), headers=as_user("bob"))
    items = client.get("/api/v1/reports/suggestions", headers=as_user("alice")).json()["items"]
    assert len(items) == 1 and items[0]["type"] == "Found"


def test_suggestions_capped_at_five(client):
    for i in range(7):
        client.post("/api/v1/reports", json=report_body(title=f"Casio calculator {i}"), headers=as_user("bob"))
    client.post("/api/v1/reports", json=lost_body(), headers=as_user("alice"))
    items = client.get("/api/v1/reports/suggestions", headers=as_user("alice")).json()["items"]
    assert len(items) == 5
