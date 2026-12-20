"""Rule-based matching. Weights and threshold live in app/config.py."""
import re
import unicodedata

from app.config import MATCH_MAX_RESULTS, MATCH_MIN_SCORE, MATCH_WEIGHTS

STOPWORDS = {
    "a", "an", "the", "on", "in", "at", "of", "and", "or", "is", "to", "my", "i",
    "with", "near", "by", "for", "found", "lost",
}


def tokenize(text: str) -> list[str]:
    """Lowercase, strip diacritics, split into unique words, drop stopwords."""
    text = unicodedata.normalize("NFD", text.lower())
    text = "".join(c for c in text if unicodedata.category(c) != "Mn").replace("đ", "d")
    seen = []
    for word in re.findall(r"[a-z0-9]+", text):
        if word not in STOPWORDS and word not in seen:
            seen.append(word)
    return seen


def make_keywords(title: str, description: str) -> list[str]:
    return tokenize(f"{title} {description}")


def score(a: dict, b: dict) -> tuple[float, list[str]]:
    """Similarity (0-100) between two reports and the list of attributes that matched."""
    total, matched = 0.0, []
    for attr in ("category", "location", "color"):
        if a[attr].strip().lower() == b[attr].strip().lower():
            total += MATCH_WEIGHTS[attr]
            matched.append(attr)
    ka, kb = set(a["keywords"]), set(b["keywords"])
    if ka and kb and (ka & kb):
        total += MATCH_WEIGHTS["keyword"] * len(ka & kb) / min(len(ka), len(kb))
        matched.append("keyword")
    return round(total, 1), matched


def find_matches(repo, reports: list[dict]) -> list[dict]:
    """Best opposite-type matches (score >= threshold, max 5) for the given reports."""
    best: dict[str, dict] = {}
    for r in reports:
        opposite = "Found" if r["type"] == "Lost" else "Lost"
        candidates = repo.query("reports", status="Available", type=opposite, category=r["category"])
        for c in candidates:
            if c["author_id"] == r["author_id"]:
                continue
            s, matched = score(r, c)
            if s < MATCH_MIN_SCORE or s <= best.get(c["report_id"], {}).get("similarity_score", -1):
                continue
            if r["type"] == "Lost":
                lost_id, found_id = r["report_id"], c["report_id"]
            else:
                lost_id, found_id = c["report_id"], r["report_id"]
            best[c["report_id"]] = {
                "match_id": f"{lost_id}_{found_id}",
                "report_id": c["report_id"],
                "title": c["title"],
                "type": c["type"],
                "category": c["category"],
                "location": c["location"],
                "color": c["color"],
                "photo_url": c.get("photo_url"),
                "similarity_score": s,
                "matched_attributes": matched,
            }
    return sorted(best.values(), key=lambda m: m["similarity_score"], reverse=True)[:MATCH_MAX_RESULTS]
