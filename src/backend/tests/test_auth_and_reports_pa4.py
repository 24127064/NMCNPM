"""Automated backend tests mapped to PA4 Auth, Report & Security test cases (TC-01..TC-25, TC-55)."""
from datetime import datetime, timedelta, timezone

from conftest import as_user, lost_body, report_body

API = "/api/v1"


# =====================================================================
# Auth & Profile (Backend portion of TC-01..TC-10)
# =====================================================================

def test_tc01_tc02_auth_profile_create_and_duplicate(client):
    """TC-01/TC-02 (backend): Create profile returns 201 Student; duplicate returns 409."""
    r1 = client.post(f"{API}/auth/profile", json={"username": "Student A"}, headers=as_user("stu_a"))
    assert r1.status_code == 201
    assert r1.json()["role"] == "Student"
    assert r1.json()["username"] == "Student A"

    r2 = client.post(f"{API}/auth/profile", json={"username": "Student A"}, headers=as_user("stu_a"))
    assert r2.status_code == 409


def test_tc05_tc09_auth_me_returns_profile_and_role(client):
    """TC-05/TC-09 (backend): /auth/me returns profile + role for Student and Admin; 404 if missing."""
    assert client.get(f"{API}/auth/me", headers=as_user("missing")).status_code == 404

    client.post(f"{API}/auth/profile", json={"username": "Alice"}, headers=as_user("alice"))
    me = client.get(f"{API}/auth/me", headers=as_user("alice"))
    assert me.status_code == 200
    assert me.json()["role"] == "Student"

    client.post(f"{API}/auth/profile", json={"username": "Admin"}, headers=as_user("admin"))
    admin_me = client.get(f"{API}/auth/me", headers=as_user("admin"))
    assert admin_me.status_code == 200
    assert admin_me.json()["role"] == "Admin"


# =====================================================================
# Lost & Found Report Creation & Validation (TC-11..TC-21)
# =====================================================================

def test_tc11_lost_report_valid_without_photo(client):
    """TC-11: Lost report with valid required fields and no photo is saved as Available."""
    r = client.post(f"{API}/reports", json=lost_body(photo_url=None), headers=as_user("alice"))
    assert r.status_code == 201
    rep = r.json()["report"]
    assert rep["type"] == "Lost"
    assert rep["status"] == "Available"
    assert rep["photo_url"] is None


def test_tc15_lost_report_empty_required_fields_rejected(client):
    """TC-15: Empty required fields are rejected with 422 VALIDATION_ERROR."""
    h = as_user("alice")
    for field in ("title", "description", "category", "location", "color"):
        bad = lost_body(**{field: ""})
        r = client.post(f"{API}/reports", json=bad, headers=h)
        assert r.status_code == 422
        assert r.json()["error"]["code"] == "VALIDATION_ERROR"


def test_tc16_item_date_today_accepted_future_rejected(client):
    """TC-16: Item date today is accepted; tomorrow (future) is rejected with 422."""
    h = as_user("alice")
    now = datetime.now(timezone.utc)
    r_today = client.post(f"{API}/reports", json=lost_body(date=now.isoformat()), headers=h)
    assert r_today.status_code == 201

    tomorrow = (now + timedelta(days=1)).isoformat()
    r_future = client.post(f"{API}/reports", json=lost_body(date=tomorrow), headers=h)
    assert r_future.status_code == 422


def test_tc17_invalid_campus_location_rejected(client):
    """TC-17 (DR-01): Location outside predefined campus list is rejected with 422."""
    r = client.post(f"{API}/reports", json=lost_body(location="Off-Campus Cafe"), headers=as_user("alice"))
    assert r.status_code == 422


def test_tc19_tc20_tc21_found_report_validation_and_private_answer(client):
    """TC-19/TC-20/TC-21: Found report requires photo and verification Q/A; answer stays private."""
    h = as_user("bob")

    # TC-20: missing photo -> 422
    assert client.post(f"{API}/reports", json=report_body(photo_url=None), headers=h).status_code == 422

    # TC-21: missing verification_answer or verification_question -> 422
    assert client.post(f"{API}/reports", json=report_body(verification_answer=None), headers=h).status_code == 422
    assert client.post(f"{API}/reports", json=report_body(verification_question=""), headers=h).status_code == 422

    # TC-19: valid Found report -> 201, private answer excluded from response
    r = client.post(f"{API}/reports", json=report_body(), headers=h)
    assert r.status_code == 201
    rep = r.json()["report"]
    assert "verification_answer" not in rep
    assert rep["verification_question"]


# =====================================================================
# Browse Pagination & Report Details Security (TC-22..TC-25)
# =====================================================================

def test_tc22_tc23_pagination_boundaries_20_and_21(client):
    """TC-23 (20 reports -> 1 page) and TC-22 (21 reports -> 20 on page 1, 1 on page 2)."""
    h = as_user("alice")
    for i in range(1, 21):
        client.post(f"{API}/reports", json=lost_body(title=f"Item {i:02d}"), headers=h)

    # TC-23: exactly 20 reports
    p1_20 = client.get(f"{API}/reports").json()
    assert p1_20["total_items"] == 20
    assert p1_20["total_pages"] == 1
    assert len(p1_20["items"]) == 20

    # TC-22: 21st report added -> 2 pages, newest first
    client.post(f"{API}/reports", json=lost_body(title="Item 21"), headers=h)
    p1_21 = client.get(f"{API}/reports?page=1").json()
    p2_21 = client.get(f"{API}/reports?page=2").json()
    assert p1_21["total_items"] == 21
    assert p1_21["total_pages"] == 2
    assert len(p1_21["items"]) == 20
    assert p1_21["items"][0]["title"] == "Item 21"
    assert len(p2_21["items"]) == 1
    assert p2_21["items"][0]["title"] == "Item 01"


def test_tc24_tc25_report_details_public_and_hides_verification_answer(client):
    """TC-24 & TC-25 (NFR-06, DR-03): Public details never expose verification_answer."""
    lost_id = client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice")).json()["report"]["report_id"]
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]

    # TC-24: Lost report details
    r_lost = client.get(f"{API}/reports/{lost_id}")
    assert r_lost.status_code == 200
    assert r_lost.json()["title"] == lost_body()["title"]

    # TC-25: Found report details (authenticated student and unauthenticated)
    for headers in (as_user("alice"), {}):
        r_found = client.get(f"{API}/reports/{found_id}", headers=headers)
        assert r_found.status_code == 200
        data = r_found.json()
        assert "verification_answer" not in data
        assert data["verification_question"] == report_body()["verification_question"]


# =====================================================================
# Security: Unauthenticated Access (TC-55)
# =====================================================================

def test_tc55_protected_endpoints_require_token(client):
    """TC-55 (NFR-05): Protected endpoints without a token return HTTP 401."""
    protected_calls = [
        ("GET", f"{API}/auth/me"),
        ("POST", f"{API}/auth/profile"),
        ("POST", f"{API}/reports"),
        ("GET", f"{API}/reports/me"),
        ("GET", f"{API}/reports/suggestions"),
        ("PUT", f"{API}/reports/rep_1"),
        ("DELETE", f"{API}/reports/rep_1"),
        ("POST", f"{API}/reports/rep_1/claims"),
        ("PATCH", f"{API}/admin/reports/rep_1/status"),
    ]
    for method, url in protected_calls:
        r = client.request(method, url)
        assert r.status_code == 401, f"Expected 401 for {method} {url}, got {r.status_code}"
