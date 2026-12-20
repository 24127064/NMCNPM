from fastapi import APIRouter, Depends, Query

from app.auth import get_current_user
from app.repository import get_repo
from app.schemas import (
    CreateReportOut,
    ReportIn,
    ReportList,
    ReportOut,
    ReportPage,
    SuggestionList,
)
from app.services import matching, reports

router = APIRouter(prefix="/reports", tags=["reports"])


@router.post("", status_code=201, response_model=CreateReportOut)
def create_report(data: ReportIn, user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    report = reports.create_report(repo, user, data)
    return {"report": report, "suggested_matches": matching.find_matches(repo, [report])}


@router.get("", response_model=ReportPage)
def list_reports(
    page: int = Query(1, ge=1),
    size: int = Query(20, ge=1, le=20),
    q: str | None = None,
    type: str | None = None,
    category: str | None = None,
    location: str | None = None,
    color: str | None = None,
    repo=Depends(get_repo),
):
    return reports.list_available(repo, page, size, q, type=type, category=category, location=location, color=color)


# Fixed paths must be declared before "/{report_id}".
@router.get("/suggestions", response_model=SuggestionList)
def suggestions(user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    mine = [r for r in reports.list_mine(repo, user) if r["status"] == "Available"]
    return {"items": matching.find_matches(repo, mine)}


@router.get("/me", response_model=ReportList)
def my_reports(user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    return {"items": reports.list_mine(repo, user)}


@router.get("/{report_id}", response_model=ReportOut)
def report_detail(report_id: str, repo=Depends(get_repo)):
    return reports.get_report(repo, report_id)


@router.put("/{report_id}", response_model=ReportOut)
def update_report(report_id: str, data: ReportIn, user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    return reports.update_report(repo, user, report_id, data)


@router.delete("/{report_id}", status_code=204)
def delete_report(report_id: str, user: dict = Depends(get_current_user), repo=Depends(get_repo)):
    reports.delete_report(repo, user, report_id)
