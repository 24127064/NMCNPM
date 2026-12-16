from typing import Literal

from fastapi import APIRouter, Depends

from app.auth import get_current_user, require_admin
from app.repository import get_repo
from app.schemas import ClaimIn, ReviewIn
from app.services import claims

router = APIRouter(tags=["claims"])


@router.post("/reports/{report_id}/claims", status_code=201)
def submit_claim(report_id: str, data: ClaimIn, user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    return claims.submit_claim(repo, user, report_id, data)


@router.get("/claims")
def list_claims(
    status: Literal["Pending", "Approved", "Rejected"] | None = None,
    report_id: str | None = None,
    user: dict = Depends(get_current_user),
    repo=Depends(get_repo),
):
    return {"items": claims.list_claims(repo, user, status, report_id)}


@router.patch("/claims/{claim_id}/review")
def review_claim(claim_id: str, body: ReviewIn, admin: dict = Depends(require_admin), repo=Depends(get_repo)):
    return claims.review_claim(repo, admin, claim_id, body.decision)
