"""All request/response models, enums and time helpers in one place."""
from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

# ---- Enums (DR-01 etc.) ----
ReportType = Literal["Lost", "Found"]
ReportStatus = Literal["Available", "Awaiting Pickup", "Closed"]
Category = Literal["Electronics", "Wallet/ID", "Keys", "Accessories", "Books/Stationery", "Other"]
Location = Literal[
    "Building A", "Building B", "Building C", "Building E", "Building F", "Building I",
    "Library", "Cafeteria", "Parking Lot", "Courtyard",
]


# ---- Time helpers (timestamps are stored as ISO-8601 UTC strings) ----
def now_iso() -> str:
    return to_iso(datetime.now(timezone.utc))


def to_iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


# ---- Auth ----
class ProfileIn(BaseModel):
    username: str = Field(min_length=1)


class UserOut(BaseModel):
    uid: str
    email: str
    username: str
    role: Literal["Student", "Admin"]
    created_at: str


# ---- Reports ----
class ReportIn(BaseModel):
    type: ReportType
    title: str = Field(min_length=1)
    description: str = Field(min_length=1)
    category: Category
    location: Location
    color: str = Field(min_length=1)
    date: datetime
    photo_url: str | None = None
    verification_question: str | None = None
    verification_answer: str | None = None

    @field_validator("date")
    @classmethod
    def not_in_future(cls, v: datetime):
        if v.tzinfo is None:
            v = v.replace(tzinfo=timezone.utc)
        if v > datetime.now(timezone.utc):
            raise ValueError("date must not be in the future")
        return v

    @model_validator(mode="after")
    def check_type_fields(self):
        if self.type == "Found":
            if not (self.photo_url and self.verification_question and self.verification_answer):
                raise ValueError("Found reports require photo_url, verification_question and verification_answer")
        else:  # Lost reports never carry verification data
            self.verification_question = None
            self.verification_answer = None
        return self


class ReportOut(BaseModel):
    """Public view of a report. verification_answer is deliberately absent (NFR-06)."""
    report_id: str
    author_id: str
    type: ReportType
    title: str
    description: str
    category: Category
    location: Location
    color: str
    date: str
    photo_url: str | None = None
    verification_question: str | None = None
    status: ReportStatus
    created_at: str
    updated_at: str


class MatchOut(BaseModel):
    match_id: str
    report_id: str
    title: str
    type: ReportType
    category: Category
    location: Location
    color: str
    photo_url: str | None = None
    similarity_score: float
    matched_attributes: list[str]


class CreateReportOut(BaseModel):
    report: ReportOut
    suggested_matches: list[MatchOut]


class ReportPage(BaseModel):
    items: list[ReportOut]
    page: int
    size: int
    total_items: int
    total_pages: int


class ReportList(BaseModel):
    items: list[ReportOut]


class SuggestionList(BaseModel):
    items: list[MatchOut]


# ---- Claims ----
class ClaimIn(BaseModel):
    claimant_name: str = Field(min_length=1)
    student_id: str = Field(pattern=r"^\d{8}$")
    phone_number: str = Field(pattern=r"^0\d{9}$")
    answer: str = Field(min_length=1)
    photo_url: str | None = None


class ReviewIn(BaseModel):
    decision: Literal["Approved", "Rejected"]


# ---- Admin ----
class StatusIn(BaseModel):
    status: ReportStatus


class ReturnIn(BaseModel):
    student_id: str | None = None  # defaults to the claimant's uid
    handover_notes: str | None = None
