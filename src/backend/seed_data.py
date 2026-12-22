"""
Seed script for ReFind (Cloud Firestore + Firebase Authentication).
Usage:
    export GOOGLE_APPLICATION_CREDENTIALS=./serviceAccountKey.json
    python backend/seed_data.py
"""

import os
import random
import re
from datetime import datetime, timedelta, timezone

import firebase_admin
from firebase_admin import auth, credentials, firestore

# ---------------------------------------------------------------------------
# 1. Initialize Firebase Admin SDK
# ---------------------------------------------------------------------------
if not firebase_admin._apps:
    cred_path = os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
    if cred_path and os.path.exists(cred_path):
        firebase_admin.initialize_app(credentials.Certificate(cred_path))
    else:
        firebase_admin.initialize_app()

db = firestore.client()

NOW = datetime.now(timezone.utc)

# ---------------------------------------------------------------------------
# 2. Shared Enums (khớp PA3 & PA4)
# ---------------------------------------------------------------------------
CATEGORIES = [
    "Electronics",
    "Wallet/ID",
    "Keys",
    "Accessories",
    "Books/Stationery",
    "Other",
]

LOCATIONS = [
    "Building A",
    "Building B",
    "Building C",
    "Building E",
    "Building F",
    "Building I",
    "Library",
    "Cafeteria",
    "Parking Lot",
    "Courtyard",
]

COLORS = ["Black", "White", "Blue", "Red", "Silver", "Green", "Brown", "Yellow"]


def extract_keywords(title: str, description: str) -> list[str]:
    """Tách từ khóa chữ thường để phục vụ Search (FR-09) & Matching (FR-08)."""
    tokens = re.findall(r"[a-z0-9]+", f"{title} {description}".lower())
    return sorted(set(t for t in tokens if len(t) >= 2))


def days_ago(n: int, hours: int = 0) -> str:
    # Same ISO-8601 UTC string format the API writes (app.schemas.to_iso). The API models
    # declare these fields as str, so Firestore Timestamp values would make it answer HTTP 500.
    return (NOW - timedelta(days=n, hours=hours)).strftime("%Y-%m-%dT%H:%M:%S.%fZ")


# ---------------------------------------------------------------------------
# 3. Seed Users (Firebase Auth + Firestore `users`)
# ---------------------------------------------------------------------------
def seed_users() -> dict[str, str]:
    users_spec = [
        ("admin@example.com", "admin123", "Campus Admin", "Admin"),
        ("student1@example.com", "password123", "Nguyen Van An", "Student"),
        ("student2@example.com", "password123", "Tran Thi Binh", "Student"),
        ("student3@example.com", "password123", "Le Minh Chau", "Student"),
    ]

    uid_map: dict[str, str] = {}

    for email, password, username, role in users_spec:
        try:
            user_record = auth.get_user_by_email(email)
        except auth.UserNotFoundError:
            user_record = auth.create_user(
                email=email,
                password=password,
                display_name=username,
            )

        uid = user_record.uid
        uid_map[email] = uid

        db.collection("users").document(uid).set(
            {
                "uid": uid,
                "email": email,
                "username": username,
                "role": role,
                "created_at": days_ago(30),
            },
            merge=True,
        )

    print(f"[OK] Seeded {len(uid_map)} users (Auth + Firestore).")
    return uid_map


# ---------------------------------------------------------------------------
# 4. Seed Reports: R01-R21 (Pagination), L1 & F-A..F-I (Matching), + 80 Perf
# ---------------------------------------------------------------------------
def build_report(
    report_id: str,
    author_id: str,
    report_type: str,
    title: str,
    description: str,
    category: str,
    location: str,
    color: str,
    incident_date: str,
    status: str = "Available",
    photo_url: str | None = None,
    verification_question: str | None = None,
    verification_answer: str | None = None,
    created_at: str | None = None,
) -> dict:
    ts = created_at or incident_date
    return {
        "report_id": report_id,
        "author_id": author_id,
        "type": report_type,  # "Lost" | "Found"
        "title": title,
        "description": description,
        "category": category,
        "location": location,
        "color": color,
        "date": incident_date,
        "photo_url": photo_url,
        "verification_question": verification_question,
        "verification_answer": verification_answer,
        "status": status,  # "Available" | "Awaiting Pickup" | "Closed"
        "keywords": extract_keywords(title, description),
        "created_at": ts,
        "updated_at": ts,
    }


def seed_reports(uid_map: dict[str, str]) -> None:
    s1 = uid_map["student1@example.com"]
    s2 = uid_map["student2@example.com"]
    s3 = uid_map["student3@example.com"]
    students = [s1, s2, s3]

    reports: list[dict] = []

    # -----------------------------------------------------------------------
    # A. Bộ test Phân trang: R01 -> R21 (21 bài Available -> 20 trang 1, 1 trang 2)
    # -----------------------------------------------------------------------
    sample_items = [
        ("Water Bottle", "Accessories", "Blue"),
        ("USB Flash Drive 64GB", "Electronics", "Silver"),
        ("Canvas Tote Bag", "Accessories", "White"),
        ("Database Systems Textbook", "Books/Stationery", "Blue"),
        ("Wireless Mouse", "Electronics", "Black"),
        ("Dormitory Keychain", "Keys", "Silver"),
        ("Leather Card Holder", "Wallet/ID", "Brown"),
    ]
    for i in range(1, 22):
        rid = f"R{i:02d}"
        name, cat, col = sample_items[(i - 1) % len(sample_items)]
        is_found = i % 2 == 0
        reports.append(
            build_report(
                report_id=rid,
                author_id=students[i % 3],
                report_type="Found" if is_found else "Lost",
                title=f"{name} #{i:02d}",
                description=f"Sample report {rid} for pagination testing (20 items/page).",
                category=cat,
                location=LOCATIONS[i % len(LOCATIONS)],
                color=col,
                incident_date=days_ago(25 - i),
                status="Available",
                photo_url=f"https://placehold.co/600x400?text={rid}" if is_found else None,
                verification_question="What brand or mark is on the item?" if is_found else None,
                verification_answer=f"Secret mark for {rid}" if is_found else None,
                created_at=days_ago(25 - i),
            )
        )

    # -----------------------------------------------------------------------
    # B. Bộ test Thuật toán Matching: L1 và F-A -> F-I (TC-26 -> TC-33)
    # Trọng số PA4: Category(30) + Color(20) + Location(20) + Keyword(30), ngưỡng >= 50
    # -----------------------------------------------------------------------
    reports.append(
        build_report(
            report_id="L1",
            author_id=s1,
            report_type="Lost",
            title="Casio fx-580VN Calculator",
            description="Lost my black Casio fx-580VN scientific calculator in Building I.",
            category="Electronics",
            location="Building I",
            color="Black",
            incident_date=days_ago(5),
            status="Available",
            photo_url=None,
            created_at=days_ago(5),
        )
    )

    matching_found_specs = [
        # (id, title, desc, cat, loc, col, status, days_ago, expected_note)
        # F-A: Khớp 100% (Cat 30 + Col 20 + Loc 20 + Kw 30 = 100)
        ("F-A", "Casio fx-580VN Calculator", "Found black Casio fx-580VN calculator on desk.", "Electronics", "Building I", "Black", "Available", 4),
        # F-B: Khớp Cat(30) + Col(20) + Kw(30) = 80 (khác Location)
        ("F-B", "Casio fx-580VN Calculator", "Black Casio calculator left in Library.", "Electronics", "Library", "Black", "Available", 4),
        # F-C: Khớp Cat(30) + Loc(20) + Col(20) = 70 (khác Keyword)
        ("F-C", "Scientific Device", "Found a black electronic device at Building I.", "Electronics", "Building I", "Black", "Available", 3),
        # F-D: Khớp Cat(30) + Kw(30) = 60 (khác Loc, Col)
        ("F-D", "Casio Calculator", "Silver Casio fx-580VN found near Cafeteria.", "Electronics", "Cafeteria", "Silver", "Available", 3),
        # F-E: Đúng ngưỡng biên 50 điểm: Cat(30) + Loc(20) = 50
        ("F-E", "Power Bank 10000mAh", "White power bank found at Building I.", "Electronics", "Building I", "White", "Available", 2),
        # F-F: Đúng ngưỡng 50 điểm (ứng viên thứ 6 để test giới hạn tối đa 5 gợi ý): Cat(30) + Col(20) = 50
        ("F-F", "Bluetooth Earbuds", "Black earbuds found at Parking Lot.", "Electronics", "Parking Lot", "Black", "Available", 2),
        # F-G: Dưới ngưỡng (40 điểm): Loc(20) + Col(20) = 40 -> KHÔNG được gợi ý
        ("F-G", "Black Umbrella", "Found a black folding umbrella at Building I.", "Accessories", "Building I", "Black", "Available", 2),
        # F-H: 0 điểm -> KHÔNG được gợi ý
        ("F-H", "Red Notebook", "Spiral notebook left at Courtyard.", "Books/Stationery", "Courtyard", "Red", "Available", 1),
        # F-I: Khớp 100 điểm nhưng status = Awaiting Pickup -> BỊ LOẠI vì không Available
        ("F-I", "Casio fx-580VN Calculator", "Black Casio fx-580VN calculator at Building I.", "Electronics", "Building I", "Black", "Awaiting Pickup", 1),
    ]

    for rid, title, desc, cat, loc, col, status, d_ago in matching_found_specs:
        reports.append(
            build_report(
                report_id=rid,
                author_id=s2,
                report_type="Found",
                title=title,
                description=desc,
                category=cat,
                location=loc,
                color=col,
                incident_date=days_ago(d_ago),
                status=status,
                photo_url=f"https://placehold.co/600x400?text={rid}",
                verification_question="What sticker or serial mark is on the back?",
                verification_answer=f"Doraemon sticker ({rid})",
                created_at=days_ago(d_ago),
            )
        )

    # -----------------------------------------------------------------------
    # C. Bộ test Hiệu năng: 80 bài đăng sinh tự động (Tổng = 111 bài > 100 cho TC-37)
    # -----------------------------------------------------------------------
    rng = random.Random(42)  # Cố định seed để dữ liệu nhất quán mọi lần chạy
    nouns = [
        "Charger", "Earphones", "Notebook", "Tumbler", "Backpack",
        "Student Card", "Key Ring", "Glasses", "Hoodie", "Pencil Case",
    ]
    for i in range(1, 81):
        rid = f"PERF_{i:03d}"
        is_found = i % 2 == 1
        cat = rng.choice(CATEGORIES)
        loc = rng.choice(LOCATIONS)
        col = rng.choice(COLORS)
        noun = rng.choice(nouns)
        d_ago = rng.randint(1, 60)

        reports.append(
            build_report(
                report_id=rid,
                author_id=rng.choice(students),
                report_type="Found" if is_found else "Lost",
                title=f"{col} {noun} #{i:03d}",
                description=f"{'Found' if is_found else 'Lost'} a {col.lower()} {noun.lower()} near {loc}.",
                category=cat,
                location=loc,
                color=col,
                incident_date=days_ago(d_ago),
                status="Available",
                photo_url=f"https://placehold.co/600x400?text={rid}" if is_found else None,
                verification_question="Describe one unique mark on this item." if is_found else None,
                verification_answer=f"Unique scratch #{i:03d}" if is_found else None,
                created_at=days_ago(d_ago, hours=i % 24),
            )
        )

    # Ghi theo batch (Firestore giới hạn 500 writes/batch)
    batch = db.batch()
    for r in reports:
        ref = db.collection("reports").document(r["report_id"])
        batch.set(ref, r, merge=True)
    batch.commit()

    print(f"[OK] Seeded {len(reports)} reports (R01-R21, L1, F-A..F-I, PERF_001..PERF_080).")


# ---------------------------------------------------------------------------
# 5. Seed Sample Claims (để test Admin Review S10 & Atomic Transaction DR-04)
# ---------------------------------------------------------------------------
def seed_claims(uid_map: dict[str, str]) -> None:
    s1 = uid_map["student1@example.com"]
    s3 = uid_map["student3@example.com"]

    claims = [
        {
            "claim_id": "CLM_001",
            "report_id": "F-A",
            "claimant_id": s1,
            "claimant_name": "Nguyen Van An",
            "student_id": "24127001",
            "phone_number": "0901234567",
            "answer": "Doraemon sticker (F-A) on the back cover.",
            "photo_url": "https://placehold.co/600x400?text=Proof1",
            "status": "Pending",
            "created_at": days_ago(1),
        },
        {
            "claim_id": "CLM_002",
            "report_id": "F-A",
            "claimant_id": s3,
            "claimant_name": "Le Minh Chau",
            "student_id": "24127003",
            "phone_number": "0909876543",
            "answer": "I think it has a plain black back.",
            "photo_url": None,
            "status": "Pending",
            "created_at": days_ago(0, hours=5),
        },
    ]

    batch = db.batch()
    for c in claims:
        batch.set(db.collection("claims").document(c["claim_id"]), c, merge=True)
    batch.commit()

    print(f"[OK] Seeded {len(claims)} pending claims on report F-A (ready to test DR-04).")


if __name__ == "__main__":
    print("Starting ReFind seed script...")
    uids = seed_users()
    seed_reports(uids)
    seed_claims(uids)
    print("Done! Test accounts:")
    print("  Admin:   admin@example.com / admin123")
    print("  Student: student1@example.com / password123")