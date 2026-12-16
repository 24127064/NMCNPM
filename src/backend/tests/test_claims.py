from conftest import as_user, claim_body, report_body

API = "/api/v1"


def make_found(client, uid="alice") -> str:
    return client.post(f"{API}/reports", json=report_body(), headers=as_user(uid)).json()["report"]["report_id"]


def make_claim(client, rid, uid="bob", **kw):
    return client.post(f"{API}/reports/{rid}/claims", json=claim_body(**kw), headers=as_user(uid))


# ---- submit ----
def test_submit_claim(client):
    rid = make_found(client)
    r = make_claim(client, rid)
    assert r.status_code == 201
    assert r.json()["status"] == "Pending" and r.json()["claimant_id"] == "bob"


def test_submit_claim_rules(client):
    rid = make_found(client)
    assert make_claim(client, rid, uid="alice").status_code == 403          # own report
    assert make_claim(client, "missing").status_code == 404
    assert make_claim(client, rid, student_id="123").status_code == 422     # 8 digits
    assert make_claim(client, rid, phone_number="9912345678").status_code == 422  # starts with 0
    lost = client.post(f"{API}/reports", json=report_body(type="Lost", photo_url=None), headers=as_user("alice"))
    assert make_claim(client, lost.json()["report"]["report_id"]).status_code == 409  # only Found


# ---- list visibility ----
def test_claim_list_visibility(client):
    rid = make_found(client)
    make_claim(client, rid, uid="bob")
    make_claim(client, rid, uid="carol")

    admin_items = client.get(f"{API}/claims", headers=as_user("admin")).json()["items"]
    assert len(admin_items) == 2
    assert admin_items[0]["verification_answer"] == "Blue Doraemon sticker"

    bob_items = client.get(f"{API}/claims", headers=as_user("bob")).json()["items"]
    assert len(bob_items) == 1 and bob_items[0]["claimant_id"] == "bob"
    assert "verification_answer" not in bob_items[0]

    assert client.get(f"{API}/claims?status=Approved", headers=as_user("admin")).json()["items"] == []


# ---- review ----
def test_admin_only_endpoints_forbidden_for_students(client):
    rid = make_found(client)
    cid = make_claim(client, rid).json()["claim_id"]
    h = as_user("alice")
    assert client.patch(f"{API}/claims/{cid}/review", json={"decision": "Approved"}, headers=h).status_code == 403
    assert client.patch(f"{API}/admin/reports/{rid}/status", json={"status": "Closed"}, headers=h).status_code == 403
    assert client.delete(f"{API}/admin/reports/{rid}", headers=h).status_code == 403
    assert client.post(f"{API}/admin/claims/{cid}/return", json={}, headers=h).status_code == 403


def test_approve_rejects_others_and_locks_report(client):
    rid = make_found(client)
    c1 = make_claim(client, rid, uid="bob").json()["claim_id"]
    c2 = make_claim(client, rid, uid="carol").json()["claim_id"]

    r = client.patch(f"{API}/claims/{c1}/review", json={"decision": "Approved"}, headers=as_user("admin"))
    assert r.status_code == 200
    assert r.json()["status"] == "Approved" and r.json()["report_status"] == "Awaiting Pickup"
    assert r.json()["reviewed_by"] == "admin"

    statuses = {c["claim_id"]: c["status"] for c in client.get(f"{API}/claims", headers=as_user("admin")).json()["items"]}
    assert statuses == {c1: "Approved", c2: "Rejected"}
    assert client.get(f"{API}/reports/{rid}").json()["status"] == "Awaiting Pickup"

    # report is locked: no new claims, no second approval
    assert make_claim(client, rid, uid="carol").status_code == 409
    assert client.patch(f"{API}/claims/{c2}/review", json={"decision": "Approved"}, headers=as_user("admin")).status_code == 409


def test_reject_keeps_report_available(client):
    rid = make_found(client)
    cid = make_claim(client, rid).json()["claim_id"]
    r = client.patch(f"{API}/claims/{cid}/review", json={"decision": "Rejected"}, headers=as_user("admin"))
    assert r.json()["status"] == "Rejected" and r.json()["report_status"] == "Available"
    assert client.patch(f"{API}/claims/{cid}/review", json={"decision": "Approved"}, headers=as_user("admin")).status_code == 409


# ---- return + admin report management ----
def test_return_closes_report(client):
    rid = make_found(client)
    cid = make_claim(client, rid).json()["claim_id"]
    admin = as_user("admin")

    # must be approved first
    assert client.post(f"{API}/admin/claims/{cid}/return", json={}, headers=admin).status_code == 409
    client.patch(f"{API}/claims/{cid}/review", json={"decision": "Approved"}, headers=admin)

    r = client.post(f"{API}/admin/claims/{cid}/return", json={"handover_notes": "Checked ID"}, headers=admin)
    assert r.status_code == 201
    assert r.json()["student_id"] == "bob" and r.json()["admin_id"] == "admin" and r.json()["report_id"] == rid
    assert client.get(f"{API}/reports/{rid}").json()["status"] == "Closed"
    assert client.post(f"{API}/admin/claims/{cid}/return", json={}, headers=admin).status_code == 409


def test_admin_status_and_delete(client):
    rid = make_found(client)
    admin = as_user("admin")
    r = client.patch(f"{API}/admin/reports/{rid}/status", json={"status": "Closed"}, headers=admin)
    assert r.status_code == 200 and r.json()["status"] == "Closed"
    assert client.patch(f"{API}/admin/reports/{rid}/status", json={"status": "Nope"}, headers=admin).status_code == 422
    assert client.delete(f"{API}/admin/reports/{rid}", headers=admin).status_code == 204
    assert client.delete(f"{API}/admin/reports/{rid}", headers=admin).status_code == 404
