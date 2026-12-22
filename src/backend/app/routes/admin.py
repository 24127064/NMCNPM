from fastapi import APIRouter, Depends, Query

from app.auth import require_admin
from app.repository import get_repo
from app.schemas import ReportOut, ReportPage, ReportStatus, ReturnIn, StatusIn, now_iso
from app.services import claims, reports

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


@router.get("/reports", response_model=ReportPage)
def list_all_reports(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=100),
    q: str | None = None,
    status: ReportStatus | None = None,
    type: str | None = None,
    category: str | None = None,
    location: str | None = None,
    color: str | None = None,
    repo=Depends(get_repo),
):
    """Every report whatever its status, for the admin screens S09/S11 (FR-13, FR-14)."""
    return reports.list_reports(
        repo, page, size, q, status=status, type=type, category=category, location=location, color=color
    )


@router.patch("/reports/{report_id}/status", response_model=ReportOut)
def set_status(report_id: str, body: StatusIn, repo=Depends(get_repo)):
    reports.get_report(repo, report_id)  # 404 if missing
    repo.set("reports", report_id, {"status": body.status, "updated_at": now_iso()})
    return reports.get_report(repo, report_id)


@router.delete("/reports/{report_id}", status_code=204)
def delete_report(report_id: str, repo=Depends(get_repo)):
    reports.get_report(repo, report_id)
    repo.delete("reports", report_id)


@router.post("/claims/{claim_id}/return", status_code=201)
def record_return(claim_id: str, body: ReturnIn, admin: dict = Depends(require_admin), repo=Depends(get_repo)):
    return claims.record_return(repo, admin, claim_id, body)
