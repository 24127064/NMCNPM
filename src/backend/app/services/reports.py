"""Report business logic."""
import math

from app.errors import AppError
from app.schemas import ReportIn, now_iso, to_iso
from app.services.matching import make_keywords, tokenize


def create_report(repo, user: dict, data: ReportIn) -> dict:
    report_id, ts = repo.new_id("reports"), now_iso()
    doc = data.model_dump()
    doc.update(
        report_id=report_id,
        author_id=user["uid"],
        date=to_iso(data.date),
        status="Available",
        keywords=make_keywords(data.title, data.description),
        created_at=ts,
        updated_at=ts,
    )
    repo.set("reports", report_id, doc)
    return doc


def get_report(repo, report_id: str) -> dict:
    report = repo.get("reports", report_id)
    if report is None:
        raise AppError(404, "Report not found")
    return report


def list_available(repo, page: int, size: int, q: str | None, **filters) -> dict:
    return list_reports(repo, page, size, q, **{**filters, "status": "Available"})


def list_reports(repo, page: int, size: int, q: str | None, **filters) -> dict:
    """Search + equality filters (including status) + newest-first pagination."""
    eq = {k: v for k, v in filters.items() if v}
    items = repo.query("reports", **eq)
    if q:
        words = tokenize(q)
        items = [
            r for r in items
            if q.lower() in r["title"].lower() or any(w in r["keywords"] for w in words)
        ]
    items.sort(key=lambda r: r["created_at"], reverse=True)
    total = len(items)
    start = (page - 1) * size
    return {
        "items": items[start:start + size],
        "page": page,
        "size": size,
        "total_items": total,
        "total_pages": math.ceil(total / size),
    }


def list_mine(repo, user: dict) -> list[dict]:
    items = repo.query("reports", author_id=user["uid"])
    return sorted(items, key=lambda r: r["created_at"], reverse=True)


def _get_owned_report(repo, user: dict, report_id: str) -> dict:
    report = get_report(repo, report_id)
    if report["author_id"] != user["uid"]:
        raise AppError(403, "You can only change your own reports")
    return report


def update_report(repo, user: dict, report_id: str, data: ReportIn) -> dict:
    report = _get_owned_report(repo, user, report_id)
    if report["status"] != "Available":
        raise AppError(409, "Only Available reports can be edited")
    report.update(data.model_dump())
    report.update(
        date=to_iso(data.date),
        keywords=make_keywords(data.title, data.description),
        updated_at=now_iso(),
    )
    repo.set("reports", report_id, report)
    return report


def delete_report(repo, user: dict, report_id: str) -> None:
    _get_owned_report(repo, user, report_id)
    repo.delete("reports", report_id)
