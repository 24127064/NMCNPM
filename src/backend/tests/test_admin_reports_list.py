"""GET /api/v1/admin/reports – every report whatever its status, for the admin screens S09 and S11 (FR-13)."""
from conftest import as_user, claim_body, lost_body, report_body

API = "/api/v1"


def _seed(client):
    h = as_user("alice")
    found = client.post(f"{API}/reports", json=report_body(), headers=h).json()["report"]
    lost = client.post(f"{API}/reports", json=lost_body(), headers=h).json()["report"]
    claim = client.post(f"{API}/reports/{found['report_id']}/claims", json=claim_body(), headers=as_user("bob")).json()
    client.patch(f"{API}/claims/{claim['claim_id']}/review", json={"decision": "Approved"}, headers=as_user("admin"))
    return found, lost


def test_admin_lists_reports_of_every_status(client):
    found, lost = _seed(client)

    # The public feed only shows Available reports ...
    public = client.get(f"{API}/reports").json()
    assert [r["report_id"] for r in public["items"]] == [lost["report_id"]]

    # ... while the admin list shows all of them, newest first, without the private answer.
    r = client.get(f"{API}/admin/reports", headers=as_user("admin"))
    assert r.status_code == 200
    body = r.json()
    assert body["total_items"] == 2
    assert [x["report_id"] for x in body["items"]] == [lost["report_id"], found["report_id"]]
    assert all("verification_answer" not in x for x in body["items"])


def test_admin_list_filters_by_status_type_and_keyword(client):
    found, _ = _seed(client)
    h = as_user("admin")

    awaiting = client.get(f"{API}/admin/reports?status=Awaiting Pickup", headers=h).json()
    assert [x["report_id"] for x in awaiting["items"]] == [found["report_id"]]

    assert client.get(f"{API}/admin/reports?type=Lost", headers=h).json()["total_items"] == 1
    assert client.get(f"{API}/admin/reports?q=casio", headers=h).json()["total_items"] == 2
    assert client.get(f"{API}/admin/reports?status=Closed", headers=h).json()["total_items"] == 0


def test_admin_list_paginates_up_to_100(client):
    h = as_user("alice")
    for i in range(25):
        client.post(f"{API}/reports", json=lost_body(title=f"Item {i:02d}"), headers=h)

    page2 = client.get(f"{API}/admin/reports?page=2&size=20", headers=as_user("admin")).json()
    assert (page2["total_items"], page2["total_pages"], len(page2["items"])) == (25, 2, 5)
    assert client.get(f"{API}/admin/reports?size=100", headers=as_user("admin")).json()["size"] == 100
    assert client.get(f"{API}/admin/reports?size=101", headers=as_user("admin")).status_code == 422


def test_admin_list_rejects_students_and_anonymous(client):
    assert client.get(f"{API}/admin/reports", headers=as_user("alice")).status_code == 403
    assert client.get(f"{API}/admin/reports").status_code == 401
    assert client.get(f"{API}/admin/reports?status=Lost", headers=as_user("admin")).status_code == 422
