"""Rule-based matching using Strategy Pattern (MatchingPolicy + MatchEngine).

Weights and threshold live in app/config.py.
"""
from abc import ABC, abstractmethod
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
    seen: list[str] = []
    for word in re.findall(r"[a-z0-9]+", text):
        if word not in STOPWORDS and word not in seen:
            seen.append(word)
    return seen


def make_keywords(title: str, description: str) -> list[str]:
    """Extract normalized keywords from report title and description."""
    return tokenize(f"{title} {description}")


class MatchingPolicy(ABC):
    """Strategy interface for scoring similarity between two reports."""

    @abstractmethod
    def calculate_score(self, source: dict, candidate: dict) -> tuple[float, list[str]]:
        """Return (similarity_score, matched_attributes) for source and candidate."""


class WeightedRuleBasedPolicy(MatchingPolicy):
    """Weighted rule-based scoring on category, location, color, and keywords."""

    def __init__(self, weights: dict[str, float] | None = None) -> None:
        self.weights = weights or MATCH_WEIGHTS

    def calculate_score(self, source: dict, candidate: dict) -> tuple[float, list[str]]:
        """Compute similarity (0-100) and matched attributes between two reports."""
        total = 0.0
        matched: list[str] = []
        for attr in ("category", "location", "color"):
            if source[attr].strip().lower() == candidate[attr].strip().lower():
                total += self.weights[attr]
                matched.append(attr)

        ka = set(source.get("keywords", []))
        kb = set(candidate.get("keywords", []))
        if ka and kb and (ka & kb):
            total += self.weights["keyword"] * len(ka & kb) / min(len(ka), len(kb))
            matched.append("keyword")

        return round(total, 1), matched


class MatchEngine:
    """Finds, scores, and ranks opposite-type candidate reports."""

    def __init__(
        self,
        repository,
        policy: MatchingPolicy | None = None,
        minimum_score: float = MATCH_MIN_SCORE,
        max_results: int = MATCH_MAX_RESULTS,
    ) -> None:
        self.repository = repository
        self.policy = policy or WeightedRuleBasedPolicy()
        self.minimum_score = minimum_score
        self.max_results = max_results

    def find_candidates(self, report: dict) -> list[dict]:
        """Query Available opposite-type reports in the same category, excluding same author."""
        opposite = "Found" if report["type"] == "Lost" else "Lost"
        candidates = self.repository.query(
            "reports",
            status="Available",
            type=opposite,
            category=report["category"],
        )
        return [c for c in candidates if c["author_id"] != report["author_id"]]

    def calculate_score(self, source: dict, candidate: dict) -> tuple[float, list[str]]:
        """Delegate scoring to the configured MatchingPolicy."""
        return self.policy.calculate_score(source, candidate)

    def select_top_matches(
        self,
        results: list[dict],
        limit: int | None = None,
    ) -> list[dict]:
        """Filter by minimum_score, sort descending by similarity_score, and cap at limit."""
        cap = self.max_results if limit is None else limit
        qualified = [r for r in results if r["similarity_score"] >= self.minimum_score]
        qualified.sort(key=lambda m: m["similarity_score"], reverse=True)
        return qualified[:cap]

    def find_matches(self, reports: list[dict]) -> list[dict]:
        """Find best opposite-type matches across the given reports."""
        best: dict[str, dict] = {}
        for report in reports:
            for candidate in self.find_candidates(report):
                s, matched = self.calculate_score(report, candidate)
                if s < self.minimum_score:
                    continue
                prev = best.get(candidate["report_id"], {}).get("similarity_score", -1)
                if s <= prev:
                    continue
                lost_id, found_id = (
                    (report["report_id"], candidate["report_id"])
                    if report["type"] == "Lost"
                    else (candidate["report_id"], report["report_id"])
                )
                best[candidate["report_id"]] = {
                    "match_id": f"{lost_id}_{found_id}",
                    "report_id": candidate["report_id"],
                    "title": candidate["title"],
                    "type": candidate["type"],
                    "category": candidate["category"],
                    "location": candidate["location"],
                    "color": candidate["color"],
                    "photo_url": candidate.get("photo_url"),
                    "similarity_score": s,
                    "matched_attributes": matched,
                }
        return self.select_top_matches(list(best.values()))


_default_policy = WeightedRuleBasedPolicy()


def score(a: dict, b: dict) -> tuple[float, list[str]]:
    """Backward-compatible wrapper around WeightedRuleBasedPolicy.calculate_score."""
    return _default_policy.calculate_score(a, b)


def find_matches(repo, reports: list[dict]) -> list[dict]:
    """Backward-compatible wrapper around MatchEngine.find_matches."""
    return MatchEngine(repo, policy=_default_policy).find_matches(reports)
