"""Authentication (Firebase ID token) and role checks, as FastAPI dependencies."""
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.errors import AppError
from app.repository import get_repo

_bearer = HTTPBearer(auto_error=False)


def get_token_user(creds: HTTPAuthorizationCredentials | None = Depends(_bearer)) -> dict:
    """Verify the Firebase ID token. Returns {"uid", "email"}. Tests override this."""
    if creds is None:
        raise AppError(401, "Missing or invalid Authorization header")
    try:
        import firebase_admin
        from firebase_admin import auth as fb_auth

        if not firebase_admin._apps:
            firebase_admin.initialize_app()
        decoded = fb_auth.verify_id_token(creds.credentials)
    except Exception:  # any verification failure (bad signature, expired, no credentials) means 401
        raise AppError(401, "Invalid or expired token") from None
    return {"uid": decoded["uid"], "email": decoded.get("email", "")}


def get_current_user(token_user: dict = Depends(get_token_user), repo=Depends(get_repo)) -> dict:
    """Logged-in user with their profile (and role) from Firestore."""
    user = repo.get("users", token_user["uid"])
    if user is None:
        raise AppError(404, "User profile not found. Call POST /auth/profile first.")
    return user


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user["role"] != "Admin":
        raise AppError(403, "Admin role required")
    return user
