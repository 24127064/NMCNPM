"""Data access layer for ReFind.

Two interchangeable stores with the same interface:
    - Core primitives: get, query, set, delete, new_id, transaction
    - Domain helpers: save_report (auto-keywords), claims/return_records CRUD,
      run_approval_transaction (DR-04), run_return_transaction (FR-14)
"""
import copy
import re
import unicodedata
import uuid
from datetime import datetime, timezone

from app import config
from app.schemas import now_iso
from app.services.matching import make_keywords

REPORT_STATUS_AVAILABLE = "Available"
REPORT_STATUS_AWAITING_PICKUP = "Awaiting Pickup"
REPORT_STATUS_CLOSED = "Closed"
CLAIM_STATUS_PENDING = "Pending"
CLAIM_STATUS_APPROVED = "Approved"
CLAIM_STATUS_REJECTED = "Rejected"

class RepositoryNotFoundError(LookupError):
    """Raised when a target document does not exist (map to HTTP 404)"""

class RepositoryConflictError(ValueError):
    """Raised on invalid state transition or DR-04 violation (map to HTTP 409)"""

def _utc_now() -> str:
    return now_iso()

def _with_report_keywords(data: dict) -> dict:
    """Tự tách keywords theo chuẩn MatchEngine nếu caller chưa truyền sẵn"""
    payload = copy.deepcopy(data)
    if "keywords" not in payload and any(k in payload for k in ("title", "description")):
        payload["keywords"] = make_keywords(
            str(payload.get("title") or ""),
            str(payload.get("description") or ""),
        )
    return payload

class _Tx:
    """Reads go straight through; writes are buffered and committed atomically"""
    def __init__(self, get, query, new_id):
        self.get, self.query, self.new_id = get, query, new_id
        self.writes: list[tuple[str, str, dict]] = []

    def set(self, col: str, doc_id: str, data: dict) -> None:
        if col == "reports":
            data = _with_report_keywords(data)
        self.writes.append((col, doc_id, data))


class _BaseRepository:
    """Domain-level methods shared by both InMemoryRepository and FirestoreRepository"""

    def save_report(self, report_id: str, data: dict) -> dict:
        payload = _with_report_keywords(data)
        payload.setdefault("report_id", report_id)
        payload["updated_at"] = _utc_now()
        self.set("reports", report_id, payload)
        return payload

    def get_report(self, report_id: str) -> dict | None:
        return self.get("reports", report_id)

    def save_claim(self, claim_id: str, data: dict) -> dict:
        payload = copy.deepcopy(data)
        payload.setdefault("claim_id", claim_id)
        payload.setdefault("status", CLAIM_STATUS_PENDING)
        payload.setdefault("created_at", _utc_now())
        self.set("claims", claim_id, payload)
        return payload

    def get_claim(self, claim_id: str) -> dict | None:
        return self.get("claims", claim_id)

    def list_claims(
        self,
        report_id: str | None = None,
        claimant_id: str | None = None,
        status: str | None = None,
    ) -> list[dict]:
        filters = {}
        if report_id is not None:
            filters["report_id"] = report_id
        if claimant_id is not None:
            filters["claimant_id"] = claimant_id
        if status is not None:
            filters["status"] = status
        return self.query("claims", **filters)

    def save_return_record(self, return_id: str, data: dict) -> dict:
        payload = copy.deepcopy(data)
        payload.setdefault("return_id", return_id)
        payload.setdefault("returned_at", _utc_now())
        self.set("return_records", return_id, payload)
        return payload

    def get_return_record(self, return_id: str) -> dict | None:
        return self.get("return_records", return_id)

    def list_return_records(
        self,
        report_id: str | None = None,
        claim_id: str | None = None,
    ) -> list[dict]:
        filters = {}
        if report_id is not None:
            filters["report_id"] = report_id
        if claim_id is not None:
            filters["claim_id"] = claim_id
        return self.query("return_records", **filters)

    def run_approval_transaction(self, claim_id: str, admin_id: str) -> dict:
        """Atomically approve 1 claim, reject all sibling pending claims, and lock the report

        Enforces DR-04: At most one Approved claim per Found report
        Raises RepositoryNotFoundError (404) or RepositoryConflictError (409)
        """
        now = _utc_now()

        def _op(tx: _Tx) -> dict:
            claim = tx.get("claims", claim_id)
            if not claim:
                raise RepositoryNotFoundError(f"Claim '{claim_id}' not found.")

            if claim.get("status") != CLAIM_STATUS_PENDING:
                raise RepositoryConflictError(
                    f"Claim '{claim_id}' cannot be approved (current status: {claim.get('status')})."
                )

            report_id = claim["report_id"]
            report = tx.get("reports", report_id)
            if not report:
                raise RepositoryNotFoundError(f"Report '{report_id}' not found.")

            if report.get("status") != REPORT_STATUS_AVAILABLE:
                raise RepositoryConflictError(
                    f"Report '{report_id}' is no longer Available (current status: {report.get('status')})."
                )

            sibling_pending_claims = tx.query(
                "claims", report_id=report_id, status=CLAIM_STATUS_PENDING
            )

            approved_patch = {
                "status": CLAIM_STATUS_APPROVED,
                "reviewed_by": admin_id,
                "reviewed_at": now,
            }
            tx.set("claims", claim_id, approved_patch)

            auto_rejected_ids: list[str] = []
            for other in sibling_pending_claims:
                other_id = other.get("claim_id")
                if other_id and other_id != claim_id:
                    tx.set(
                        "claims",
                        other_id,
                        {
                            "status": CLAIM_STATUS_REJECTED,
                            "reviewed_by": admin_id,
                            "reviewed_at": now,
                        },
                    )
                    auto_rejected_ids.append(other_id)

            tx.set(
                "reports",
                report_id,
                {
                    "status": REPORT_STATUS_AWAITING_PICKUP,
                    "updated_at": now,
                },
            )

            return {
                "claim": {**claim, **approved_patch},
                "report_status": REPORT_STATUS_AWAITING_PICKUP,
                "auto_rejected_claim_ids": auto_rejected_ids,
            }

        return self.transaction(_op)

    def run_return_transaction(
        self,
        claim_id: str,
        admin_id: str,
        student_id: str | None = None,
        handover_notes: str = "",
    ) -> dict:
        """Atomically record physical item handover and close the report (FR-14)

        Requires claim == Approved and report == Awaiting Pickup
        Raises RepositoryNotFoundError (404) or RepositoryConflictError (409)
        """
        now = _utc_now()

        def _op(tx: _Tx) -> dict:
            claim = tx.get("claims", claim_id)
            if not claim:
                raise RepositoryNotFoundError(f"Claim '{claim_id}' not found.")

            if claim.get("status") != CLAIM_STATUS_APPROVED:
                raise RepositoryConflictError(
                    f"Only an Approved claim can be returned (current status: {claim.get('status')})"
                )

            report_id = claim["report_id"]
            report = tx.get("reports", report_id)
            if not report:
                raise RepositoryNotFoundError(f"Report '{report_id}' not found.")

            if report.get("status") != REPORT_STATUS_AWAITING_PICKUP:
                raise RepositoryConflictError(
                    f"Report '{report_id}' must be Awaiting Pickup (current status: {report.get('status')})"
                )

            existing_returns = tx.query("return_records", report_id=report_id)
            if existing_returns:
                raise RepositoryConflictError(
                    f"Return record already exists for report '{report_id}'."
                )

            return_id = tx.new_id("return_records")
            record = {
                "return_id": return_id,
                "report_id": report_id,
                "claim_id": claim_id,
                "student_id": student_id or claim.get("claimant_id") or claim.get("student_id"),
                "admin_id": admin_id,
                "handover_notes": handover_notes,
                "returned_at": now,
            }
            tx.set("return_records", return_id, record)
            tx.set(
                "reports",
                report_id,
                {
                    "status": REPORT_STATUS_CLOSED,
                    "updated_at": now,
                },
            )
            return record

        return self.transaction(_op)

    runApprovalTransaction = run_approval_transaction
    runReturnTransaction = run_return_transaction

class InMemoryRepository(_BaseRepository):
    def __init__(self):
        self.data: dict[str, dict[str, dict]] = {}

    def get(self, col, doc_id):
        doc = self.data.get(col, {}).get(doc_id)
        return copy.deepcopy(doc) if doc is not None else None

    def query(self, col, **equals):
        return [
            copy.deepcopy(d)
            for d in self.data.get(col, {}).values()
            if all(d.get(k) == v for k, v in equals.items())
        ]

    def set(self, col, doc_id, data):
        payload = _with_report_keywords(data) if col == "reports" else copy.deepcopy(data)
        self.data.setdefault(col, {}).setdefault(doc_id, {}).update(payload)

    def delete(self, col, doc_id):
        self.data.get(col, {}).pop(doc_id, None)

    def new_id(self, col):
        return f"{col[:3]}_{uuid.uuid4().hex[:8]}"

    def transaction(self, fn):
        tx = _Tx(self.get, self.query, self.new_id)
        result = fn(tx)  # if fn raises, nothing is written
        for col, doc_id, data in tx.writes:
            self.set(col, doc_id, data)
        return result

class FirestoreRepository(_BaseRepository):
    def __init__(self):
        import firebase_admin
        from firebase_admin import firestore

        if not firebase_admin._apps:
            firebase_admin.initialize_app()
        self.db = firestore.client()
        self._firestore = firestore

    def _ref(self, col, doc_id):
        return self.db.collection(col).document(doc_id)

    def _query(self, col, equals, transaction=None):
        from google.cloud.firestore_v1.base_query import FieldFilter

        q = self.db.collection(col)
        for k, v in equals.items():
            q = q.where(filter=FieldFilter(k, "==", v))
        return [d.to_dict() for d in q.stream(transaction=transaction)]

    def get(self, col, doc_id):
        snap = self._ref(col, doc_id).get()
        return snap.to_dict() if snap.exists else None

    def query(self, col, **equals):
        return self._query(col, equals)

    def set(self, col, doc_id, data):
        payload = _with_report_keywords(data) if col == "reports" else data
        self._ref(col, doc_id).set(payload, merge=True)

    def delete(self, col, doc_id):
        self._ref(col, doc_id).delete()

    def new_id(self, col):
        return self.db.collection(col).document().id

    def transaction(self, fn):
        @self._firestore.transactional
        def run(txn):
            def get(col, doc_id):
                snap = self._ref(col, doc_id).get(transaction=txn)
                return snap.to_dict() if snap.exists else None

            tx = _Tx(get, lambda col, **eq: self._query(col, eq, txn), self.new_id)
            result = fn(tx)
            for col, doc_id, data in tx.writes:
                txn.set(self._ref(col, doc_id), data, merge=True)
            return result

        return run(self.db.transaction())

_repo = None

def get_repo():
    """FastAPI dependency. Tests override this with a fresh InMemoryRepository"""
    global _repo
    if _repo is None:
        _repo = FirestoreRepository() if config.USE_FIRESTORE else InMemoryRepository()
    return _repo