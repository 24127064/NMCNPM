"""Test setup: in-memory repo + fake auth. Act as a user by sending the X-Test-Uid header."""
from datetime import datetime, timedelta, timezone

import pytest
from fastapi import Request
from fastapi.testclient import TestClient

from app.auth import get_token_user
from app.errors import AppError
from app.main import app
from app.repository import InMemoryRepository, get_repo


def fake_token_user(request: Request):
    uid = request.headers.get("x-test-uid")
    if not uid:
        raise AppError(401, "Missing token")
    return {"uid": uid, "email": f"{uid}@student.test"}


@pytest.fixture
def repo():
    r = InMemoryRepository()
    for uid, role in (("alice", "Student"), ("bob", "Student"), ("carol", "Student"), ("admin", "Admin")):
        r.set("users", uid, {"uid": uid, "email": f"{uid}@student.test", "username": uid, "role": role,
                             "created_at": "2026-01-01T00:00:00.000Z"})
    return r


@pytest.fixture
def client(repo):
    app.dependency_overrides[get_repo] = lambda: repo
    app.dependency_overrides[get_token_user] = fake_token_user
    yield TestClient(app)
    app.dependency_overrides.clear()


def as_user(uid: str) -> dict:
    return {"X-Test-Uid": uid}


def report_body(**overrides) -> dict:
    """A valid Found report; override fields (e.g. type="Lost") as needed."""
    body = {
        "type": "Found",
        "title": "Casio fx-580VN X Calculator",
        "description": "Found on desk in row 3, black cover.",
        "category": "Electronics",
        "location": "Building I",
        "color": "Black",
        "date": (datetime.now(timezone.utc) - timedelta(days=1)).isoformat(),
        "photo_url": "https://example.com/calc.jpg",
        "verification_question": "What sticker is on the back?",
        "verification_answer": "Blue Doraemon sticker",
    }
    body.update(overrides)
    return body


def lost_body(**overrides) -> dict:
    base = report_body(type="Lost", title="Lost Casio 580 Calculator", description="Black calculator lost in class",
                       photo_url=None, verification_question=None, verification_answer=None)
    base.update(overrides)
    return base


def claim_body(**overrides) -> dict:
    body = {"claimant_name": "Bob B", "student_id": "24127099", "phone_number": "0912345678",
            "answer": "blue doraemon", "photo_url": None}
    body.update(overrides)
    return body
