"""Claim, review and return workflows."""
from app.errors import AppError
from app.schemas import ClaimIn, ReturnIn, now_iso
from app.services.reports import get_report


def submit_claim(repo, user: dict, report_id: str, data: ClaimIn) -> dict:
    report = get_report(repo, report_id)
    if report["author_id"] == user["uid"]:
        raise AppError(403, "You cannot claim your own report")
    if report["type"] != "Found" or report["status"] != "Available":
        raise AppError(409, "Only Available Found reports can be claimed")
    claim_id = repo.new_id("claims")
    doc = data.model_dump()
    doc.update(
        claim_id=claim_id,
        report_id=report_id,
        claimant_id=user["uid"],
        status="Pending",
        reviewed_by=None,
        reviewed_at=None,
        created_at=now_iso(),
    )
    repo.set("claims", claim_id, doc)
    return doc


def list_claims(repo, user: dict, status: str | None, report_id: str | None) -> list[dict]:
    is_admin = user["role"] == "Admin"
    eq = {k: v for k, v in {"status": status, "report_id": report_id}.items() if v}
    if not is_admin:
        eq["claimant_id"] = user["uid"]
    items = []
    for claim in repo.query("claims", **eq):
        report = repo.get("reports", claim["report_id"]) or {}
        claim["report_title"] = report.get("title")
        claim["verification_question"] = report.get("verification_question")
        if is_admin:  # NFR-06: only admins see the finder's answer
            claim["verification_answer"] = report.get("verification_answer")
        items.append(claim)
    return sorted(items, key=lambda c: c["created_at"], reverse=True)


def review_claim(repo, admin: dict, claim_id: str, decision: str) -> dict:
    ts = now_iso()
    review = {"reviewed_by": admin["uid"], "reviewed_at": ts}

    def run(tx):
        claim = tx.get("claims", claim_id)
        if claim is None:
            raise AppError(404, "Claim not found")
        report = tx.get("reports", claim["report_id"])
        if claim["status"] != "Pending":
            raise AppError(409, "Claim has already been reviewed")
        if decision == "Approved":
            if report is None or report["status"] != "Available":
                raise AppError(409, "Report is no longer Available")
            for other in tx.query("claims", report_id=claim["report_id"], status="Pending"):
                if other["claim_id"] != claim_id:
                    tx.set("claims", other["claim_id"], {"status": "Rejected", **review})
            tx.set("reports", report["report_id"], {"status": "Awaiting Pickup", "updated_at": ts})
            report["status"] = "Awaiting Pickup"
        tx.set("claims", claim_id, {"status": decision, **review})
        return {
            "claim_id": claim_id,
            "report_id": claim["report_id"],
            "status": decision,
            "report_status": report["status"] if report else None,
            **review,
        }

    return repo.transaction(run)


def record_return(repo, admin: dict, claim_id: str, data: ReturnIn) -> dict:
    ts = now_iso()

    def run(tx):
        claim = tx.get("claims", claim_id)
        if claim is None:
            raise AppError(404, "Claim not found")
        report = tx.get("reports", claim["report_id"])
        if claim["status"] != "Approved" or report is None or report["status"] != "Awaiting Pickup":
            raise AppError(409, "Claim must be Approved and report Awaiting Pickup")
        record = {
            "return_id": tx.new_id("return_records"),
            "report_id": claim["report_id"],
            "claim_id": claim_id,
            "student_id": data.student_id or claim["claimant_id"],
            "admin_id": admin["uid"],
            "handover_notes": data.handover_notes,
            "returned_at": ts,
        }
        tx.set("return_records", record["return_id"], record)
        tx.set("reports", report["report_id"], {"status": "Closed", "updated_at": ts})
        return record

    return repo.transaction(run)
