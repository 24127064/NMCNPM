from fastapi import APIRouter, Depends

from app.auth import require_admin
from app.repository import get_repo
from app.schemas import ReportOut, ReturnIn, StatusIn, now_iso
from app.services import claims, reports

router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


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
