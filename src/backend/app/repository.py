"""Data access. Two interchangeable stores with the same tiny interface:

    get(col, id) -> dict | None
    query(col, **equals) -> list[dict]      (equality filters only)
    set(col, id, data)                      (upsert / merge)
    delete(col, id)
    new_id(col) -> str
    transaction(fn) -> fn(tx) result        (tx has get/query/new_id/set; writes commit together)

Anything fancier (sorting, search, pagination) is done in Python by the services.
"""
import copy
import uuid

from app import config


class _Tx:
    """Reads go straight through; writes are buffered and committed at the end."""

    def __init__(self, get, query, new_id):
        self.get, self.query, self.new_id = get, query, new_id
        self.writes: list[tuple[str, str, dict]] = []

    def set(self, col: str, doc_id: str, data: dict) -> None:
        self.writes.append((col, doc_id, data))


class InMemoryRepository:
    def __init__(self):
        self.data: dict[str, dict[str, dict]] = {}

    def get(self, col, doc_id):
        doc = self.data.get(col, {}).get(doc_id)
        return copy.deepcopy(doc) if doc is not None else None

    def query(self, col, **equals):
        return [
            copy.deepcopy(d) for d in self.data.get(col, {}).values()
            if all(d.get(k) == v for k, v in equals.items())
        ]

    def set(self, col, doc_id, data):
        self.data.setdefault(col, {}).setdefault(doc_id, {}).update(copy.deepcopy(data))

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


class FirestoreRepository:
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
        self._ref(col, doc_id).set(data, merge=True)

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
    """FastAPI dependency. Tests override this with a fresh InMemoryRepository."""
    global _repo
    if _repo is None:
        _repo = FirestoreRepository() if config.USE_FIRESTORE else InMemoryRepository()
    return _repo
