from fastapi import APIRouter, Depends

from app.auth import get_current_user, get_token_user
from app.errors import AppError
from app.repository import get_repo
from app.schemas import ProfileIn, UserOut, now_iso

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/profile", status_code=201, response_model=UserOut)
def create_profile(body: ProfileIn, token_user: dict = Depends(get_token_user), repo=Depends(get_repo)):
    if repo.get("users", token_user["uid"]) is not None:
        raise AppError(409, "Profile already exists")
    user = {
        "uid": token_user["uid"],
        "email": token_user["email"],
        "username": body.username,
        "role": "Student",  # admins are promoted by hand in Firestore
        "created_at": now_iso(),
    }
    repo.set("users", user["uid"], user)
    return user


@router.get("/me", response_model=UserOut)
def me(user: dict = Depends(get_current_user)):
    return user
