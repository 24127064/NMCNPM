from datetime import datetime, timedelta, timezone

from conftest import as_user, lost_body, report_body

API = "/api/v1"


def test_health(client):
    assert client.get("/health").json() == {"status": "ok"}


# ---- auth ----
def test_profile_flow(client, repo):
    assert client.get(f"{API}/auth/me").status_code == 401
    r = client.post(f"{API}/auth/profile", json={"username": "Newbie"}, headers=as_user("newbie"))
    assert r.status_code == 201 and r.json()["role"] == "Student"
    assert client.post(f"{API}/auth/profile", json={"username": "x"}, headers=as_user("newbie")).status_code == 409
    assert client.get(f"{API}/auth/me", headers=as_user("newbie")).json()["username"] == "Newbie"


def test_no_profile_is_404(client):
    assert client.get(f"{API}/auth/me", headers=as_user("ghost")).status_code == 404


# ---- create / validation ----
def test_create_found_report_hides_answer(client):
    r = client.post(f"{API}/reports", json=report_body(), headers=as_user("alice"))
    assert r.status_code == 201
    report = r.json()["report"]
    assert report["status"] == "Available" and report["author_id"] == "alice"
    assert "verification_answer" not in report
    detail = client.get(f"{API}/reports/{report['report_id']}").json()  # public, no auth
    assert "verification_answer" not in detail and detail["verification_question"]


def test_create_requires_login(client):
    assert client.post(f"{API}/reports", json=report_body()).status_code == 401


def test_validation_errors(client):
    h = as_user("alice")
    future = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()
    for bad in (
        report_body(photo_url=None),                       # Found needs photo
        report_body(verification_answer=None),             # Found needs answer
        report_body(date=future),                          # no future dates
        report_body(location="Moon Base"),                 # DR-01
        report_body(category="Pets"),
    ):
        r = client.post(f"{API}/reports", json=bad, headers=h)
        assert r.status_code == 422
        assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_lost_report_without_photo_ok_and_verification_dropped(client):
    r = client.post(f"{API}/reports", json=lost_body(verification_answer="leak"), headers=as_user("alice"))
    assert r.status_code == 201
    assert r.json()["report"]["verification_question"] is None


# ---- list / search / filter ----
def test_list_filter_search_paginate(client):
    h = as_user("alice")
    for i in range(23):
        client.post(f"{API}/reports", json=lost_body(title=f"Item {i}", description="thing"), headers=h)
    client.post(f"{API}/reports", json=lost_body(title="Blue umbrella", category="Other", location="Library"), headers=h)

    p1 = client.get(f"{API}/reports").json()
    assert p1["size"] == 20 and len(p1["items"]) == 20 and p1["total_items"] == 24 and p1["total_pages"] == 2
    assert p1["items"][0]["title"] == "Blue umbrella"  # newest first
    assert len(client.get(f"{API}/reports?page=2").json()["items"]) == 4
    assert client.get(f"{API}/reports?size=50").status_code == 422

    assert client.get(f"{API}/reports?q=umbrella").json()["total_items"] == 1
    assert client.get(f"{API}/reports?category=Other&location=Library").json()["total_items"] == 1
    assert client.get(f"{API}/reports?type=Found").json()["total_items"] == 0


def test_list_only_available(client):
    rid = client.post(f"{API}/reports", json=report_body(), headers=as_user("alice")).json()["report"]["report_id"]
    client.patch(f"{API}/admin/reports/{rid}/status", json={"status": "Closed"}, headers=as_user("admin"))
    assert client.get(f"{API}/reports").json()["total_items"] == 0


# ---- my reports / edit / delete ----
def test_my_reports(client):
    client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice"))
    client.post(f"{API}/reports", json=lost_body(), headers=as_user("bob"))
    items = client.get(f"{API}/reports/me", headers=as_user("alice")).json()["items"]
    assert len(items) == 1 and items[0]["author_id"] == "alice"


def test_owner_can_edit_and_delete_others_cannot(client):
    rid = client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice")).json()["report"]["report_id"]
    new = lost_body(title="Changed title")

    assert client.put(f"{API}/reports/{rid}", json=new, headers=as_user("bob")).status_code == 403
    r = client.put(f"{API}/reports/{rid}", json=new, headers=as_user("alice"))
    assert r.status_code == 200 and r.json()["title"] == "Changed title"

    assert client.delete(f"{API}/reports/{rid}", headers=as_user("bob")).status_code == 403
    assert client.delete(f"{API}/reports/{rid}", headers=as_user("alice")).status_code == 204
    assert client.get(f"{API}/reports/{rid}").status_code == 404


def test_cannot_edit_non_available(client):
    rid = client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice")).json()["report"]["report_id"]
    client.patch(f"{API}/admin/reports/{rid}/status", json={"status": "Closed"}, headers=as_user("admin"))
    assert client.put(f"{API}/reports/{rid}", json=lost_body(), headers=as_user("alice")).status_code == 409
