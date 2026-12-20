"""Automated backend tests mapped to PA4 Search, Filter, My Reports, Claim, Admin & Security (TC-34..TC-53, TC-56)."""
import time

from conftest import as_user, claim_body, lost_body, report_body

API = "/api/v1"


# =====================================================================
# Performance, Search & Filter (TC-34..TC-37)
# =====================================================================

def test_tc34_matching_performance_under_3000ms(client):
    """TC-34 (NFR-02): Report creation + automated matching completes within 3,000 ms."""
    client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice"))

    start = time.perf_counter()
    r = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob"))
    elapsed_ms = (time.perf_counter() - start) * 1000

    assert r.status_code == 201
    assert len(r.json()["suggested_matches"]) == 1
    assert elapsed_ms <= 3000, f"Matching took {elapsed_ms:.1f} ms (> 3000 ms)"


def test_tc35_tc36_search_case_insensitive_and_combined_filters(client):
    """TC-35 & TC-36: Case-insensitive keyword search and combined category/location/type filters."""
    h = as_user("alice")
    client.post(f"{API}/reports", json=lost_body(title="Blue Umbrella", category="Other", location="Library"), headers=h)
    client.post(f"{API}/reports", json=report_body(title="Black Umbrella", category="Other", location="Library"), headers=h)
    client.post(f"{API}/reports", json=lost_body(title="Red Key", category="Keys", location="Building I"), headers=h)

    # TC-35: case-insensitive search
    r_search = client.get(f"{API}/reports?q=UMBRELLA").json()
    assert r_search["total_items"] == 2

    # TC-36: combined filter (category + location + type)
    r_filter = client.get(f"{API}/reports?category=Other&location=Library&type=Found").json()
    assert r_filter["total_items"] == 1
    assert r_filter["items"][0]["title"] == "Black Umbrella"


def test_tc37_search_and_filter_100_reports_under_2000ms(client):
    """TC-37 (NFR-01): Search and filter across 100 seeded reports completes within 2,000 ms."""
    h = as_user("alice")
    for i in range(99):
        client.post(f"{API}/reports", json=lost_body(title=f"Item {i:03d}"), headers=h)
    client.post(f"{API}/reports", json=lost_body(title="Target Calculator", category="Electronics", location="Library"), headers=h)

    start = time.perf_counter()
    r = client.get(f"{API}/reports?q=target&category=Electronics&location=Library")
    elapsed_ms = (time.perf_counter() - start) * 1000

    assert r.status_code == 200
    assert r.json()["total_items"] == 1
    assert elapsed_ms <= 2000, f"Search/filter took {elapsed_ms:.1f} ms (> 2000 ms)"


# =====================================================================
# My Reports & Ownership Security (TC-38..TC-40)
# =====================================================================

def test_tc38_tc39_tc40_owner_edit_delete_and_other_student_forbidden(client):
    """TC-38..TC-40 (NFR-05): Owner can edit/delete own report; another student gets HTTP 403."""
    rid = client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice")).json()["report"]["report_id"]

    # TC-40: other student cannot edit or delete
    assert client.put(f"{API}/reports/{rid}", json=lost_body(title="Hacked"), headers=as_user("bob")).status_code == 403
    assert client.delete(f"{API}/reports/{rid}", headers=as_user("bob")).status_code == 403

    # TC-38: owner can edit
    r_edit = client.put(f"{API}/reports/{rid}", json=lost_body(title="Updated Wallet"), headers=as_user("alice"))
    assert r_edit.status_code == 200
    assert r_edit.json()["title"] == "Updated Wallet"

    # TC-39: owner can delete
    assert client.delete(f"{API}/reports/{rid}", headers=as_user("alice")).status_code == 204
    assert client.get(f"{API}/reports/{rid}").status_code == 404


# =====================================================================
# Claim Workflow & Validation (TC-41..TC-46, TC-56)
# =====================================================================

def test_tc41_tc42_tc43_tc44_claim_eligibility_rules(client):
    """TC-41..TC-44 (DT1, DR-04): Claim eligibility for Found/Available/non-owner."""
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    lost_id = client.post(f"{API}/reports", json=lost_body(), headers=as_user("bob")).json()["report"]["report_id"]

    # TC-42: owner cannot claim own found report
    assert client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("bob")).status_code in (400, 403)

    # TC-44: cannot claim a Lost report
    assert client.post(f"{API}/reports/{lost_id}/claims", json=claim_body(), headers=as_user("alice")).status_code in (400, 409, 422)

    # TC-41: valid claim saved as Pending
    r_ok = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("alice"))
    assert r_ok.status_code == 201
    assert r_ok.json()["status"] == "Pending"

    # TC-43: cannot claim when report is no longer Available
    client.patch(f"{API}/admin/reports/{found_id}/status", json={"status": "Closed"}, headers=as_user("admin"))
    assert client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("charlie")).status_code in (404, 409)


def test_tc45_tc46_claim_student_id_and_phone_boundaries(client):
    """TC-45 & TC-46: Boundary validation for student_id (7/8/9 digits) and phone_number (9/10/11 digits, leading 0)."""
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    h = as_user("alice")

    # TC-45: 7 and 9 digits rejected
    for bad_id in ("2412345", "241234567", "2412345a"):
        assert client.post(f"{API}/reports/{found_id}/claims", json=claim_body(student_id=bad_id), headers=h).status_code == 422

    # TC-46: 9 digits, 11 digits, or not starting with 0 rejected
    for bad_phone in ("091234567", "09123456789", "1912345678"):
        assert client.post(f"{API}/reports/{found_id}/claims", json=claim_body(phone_number=bad_phone), headers=h).status_code == 422


def test_tc56_claim_details_hidden_from_other_students(client):
    """TC-56 (NFR-06): Another student cannot view another student's claim details."""
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    claim_id = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("alice")).json()["claim_id"]

    r_other = client.get(f"{API}/claims", headers=as_user("carol"))
    assert r_other.status_code == 200
    assert all(c["claim_id"] != claim_id for c in r_other.json()["items"])

    r_owner = client.get(f"{API}/claims", headers=as_user("alice"))
    assert r_owner.status_code == 200
    assert any(c["claim_id"] == claim_id for c in r_owner.json()["items"])


# =====================================================================
# Admin Moderation & Return Recording (TC-47..TC-53)
# =====================================================================

def test_tc47_tc49_tc50_tc51_approve_claim_atomic_and_auth(client):
    """TC-47, TC-49, TC-50, TC-51 (DT2, DR-04, NFR-05): Approve claim atomically, block re-approval and student access."""
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    c1 = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("alice")).json()["claim_id"]
    c2 = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(student_id="24129999"), headers=as_user("carol")).json()["claim_id"]

    # TC-51: student cannot approve claim -> 403
    assert client.patch(f"{API}/claims/{c1}/review", json={"decision": "Approved"}, headers=as_user("alice")).status_code == 403

    # TC-47: admin approves c1 -> report Awaiting Pickup, c2 auto-Rejected
    r_app = client.patch(f"{API}/claims/{c1}/review", json={"decision": "Approved"}, headers=as_user("admin"))
    assert r_app.status_code == 200
    assert r_app.json()["status"] == "Approved"
    assert client.get(f"{API}/reports/{found_id}").json()["status"] == "Awaiting Pickup"
    admin_claims = {c["claim_id"]: c for c in client.get(f"{API}/claims", headers=as_user("admin")).json()["items"]}
    assert admin_claims[c2]["status"] == "Rejected"

    # TC-49: already processed claim cannot be approved again
    assert client.patch(f"{API}/claims/{c1}/review", json={"decision": "Approved"}, headers=as_user("admin")).status_code == 409

    # TC-50: claim cannot be approved when report is no longer Available
    assert client.patch(f"{API}/claims/{c2}/review", json={"decision": "Approved"}, headers=as_user("admin")).status_code == 409


def test_tc48_reject_claim_keeps_report_available(client):
    """TC-48 (DT2): Rejecting a claim keeps the report Available."""
    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    c1 = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("alice")).json()["claim_id"]

    r_rej = client.patch(f"{API}/claims/{c1}/review", json={"decision": "Rejected"}, headers=as_user("admin"))
    assert r_rej.status_code == 200
    assert r_rej.json()["status"] == "Rejected"
    assert client.get(f"{API}/reports/{found_id}").json()["status"] == "Available"


def test_tc52_tc53_admin_manage_report_and_record_return(client):
    """TC-52 & TC-53: Admin updates status/deletes duplicate report; records return -> report Closed."""
    dup_id = client.post(f"{API}/reports", json=lost_body(), headers=as_user("alice")).json()["report"]["report_id"]
    assert client.delete(f"{API}/admin/reports/{dup_id}", headers=as_user("admin")).status_code == 204

    found_id = client.post(f"{API}/reports", json=report_body(), headers=as_user("bob")).json()["report"]["report_id"]
    c1 = client.post(f"{API}/reports/{found_id}/claims", json=claim_body(), headers=as_user("alice")).json()["claim_id"]
    client.patch(f"{API}/claims/{c1}/review", json={"decision": "Approved"}, headers=as_user("admin"))

    # TC-53: record return -> report becomes Closed
    r_ret = client.post(
        f"{API}/admin/claims/{c1}/return",
        json={"recipient_name": "Nguyen Van A", "recipient_student_id": "24123456", "notes": "Returned at office"},
        headers=as_user("admin"),
    )
    assert r_ret.status_code == 201
    assert client.get(f"{API}/reports/{found_id}").json()["status"] == "Closed"
