"""Dedicated unit tests for MatchEngine, MatchingPolicy, and WeightedRuleBasedPolicy."""
from app.services.matching import (
    MatchEngine,
    MatchingPolicy,
    WeightedRuleBasedPolicy,
    make_keywords,
    tokenize,
)


class FakeRepo:
    """In-memory fake repository for isolated MatchEngine unit tests."""

    def __init__(self, reports: list[dict] | None = None) -> None:
        self.reports = reports or []

    def query(self, collection: str, **filters) -> list[dict]:
        assert collection == "reports"
        return [
            r for r in self.reports
            if all(r.get(k) == v for k, v in filters.items())
        ]


def _make_report(
    report_id: str,
    *,
    author_id: str = "u1",
    rtype: str = "Lost",
    category: str = "Electronics",
    location: str = "Building I",
    color: str = "Black",
    title: str = "Casio FX-580VN",
    description: str = "Black calculator",
    status: str = "Available",
) -> dict:
    return {
        "report_id": report_id,
        "author_id": author_id,
        "type": rtype,
        "status": status,
        "category": category,
        "location": location,
        "color": color,
        "title": title,
        "description": description,
        "keywords": make_keywords(title, description),
        "photo_url": None,
    }


def test_tokenize_normalizes_vietnamese_and_drops_stopwords():
    tokens = tokenize("Đồ dùng: Thẻ Sinh Viên found on the desk, desk!")
    assert tokens == ["do", "dung", "sinh", "vien", "desk"]


def test_policy_calculate_score_all_branches():
    policy = WeightedRuleBasedPolicy()
    src = _make_report("r1")

    # Full match -> 100.0
    full = _make_report("r2", author_id="u2", rtype="Found")
    s_full, m_full = policy.calculate_score(src, full)
    assert s_full == 100.0
    assert set(m_full) == {"category", "location", "color", "keyword"}

    # Category only -> 30.0 (no location, no color, no keyword overlap)
    cat_only = _make_report(
        "r3",
        author_id="u2",
        rtype="Found",
        location="Library",
        color="Red",
        title="Charger",
        description="White cable",
    )
    s_cat, m_cat = policy.calculate_score(src, cat_only)
    assert s_cat == 30.0
    assert m_cat == ["category"]

    # Empty keywords branch
    no_kw = {**_make_report("r4", author_id="u2", rtype="Found"), "keywords": []}
    s_nokw, m_nokw = policy.calculate_score(src, no_kw)
    assert "keyword" not in m_nokw
    assert s_nokw == 70.0


def test_policy_custom_weights():
    custom = WeightedRuleBasedPolicy(
        weights={"category": 40, "location": 20, "color": 20, "keyword": 20}
    )
    src = _make_report("r1")
    cand = _make_report("r2", author_id="u2", rtype="Found", location="Library")
    score, matched = custom.calculate_score(src, cand)
    assert score == 80.0
    assert set(matched) == {"category", "color", "keyword"}


def test_engine_find_candidates_filters_opposite_type_and_same_author():
    lost = _make_report("l1", author_id="alice", rtype="Lost", category="Wallet")
    found_bob = _make_report("f1", author_id="bob", rtype="Found", category="Wallet")
    found_alice = _make_report("f2", author_id="alice", rtype="Found", category="Wallet")
    found_other_cat = _make_report("f3", author_id="bob", rtype="Found", category="Keys")
    found_closed = _make_report("f4", author_id="bob", rtype="Found", category="Wallet", status="Closed")

    engine = MatchEngine(FakeRepo([lost, found_bob, found_alice, found_other_cat, found_closed]))
    candidates = engine.find_candidates(lost)
    assert [c["report_id"] for c in candidates] == ["f1"]


def test_engine_select_top_matches_threshold_sort_and_cap():
    engine = MatchEngine(FakeRepo(), minimum_score=50, max_results=5)
    results = [
        {"report_id": "below", "similarity_score": 49.9},
        {"report_id": "exact", "similarity_score": 50.0},
        {"report_id": "mid1", "similarity_score": 70.0},
        {"report_id": "top", "similarity_score": 100.0},
        {"report_id": "mid2", "similarity_score": 80.0},
        {"report_id": "mid3", "similarity_score": 60.0},
        {"report_id": "mid4", "similarity_score": 90.0},
    ]
    top = engine.select_top_matches(results)
    assert [r["report_id"] for r in top] == ["top", "mid4", "mid2", "mid1", "mid3"]
    assert len(engine.select_top_matches(results, limit=2)) == 2


def test_engine_find_matches_deduplicates_and_formats_match_id():
    lost_a = _make_report("l1", author_id="alice", rtype="Lost", location="Library", color="Red")
    lost_b = _make_report("l2", author_id="alice", rtype="Lost")  # stronger match
    found_bob = _make_report("f1", author_id="bob", rtype="Found")

    engine = MatchEngine(FakeRepo([found_bob]))
    matches = engine.find_matches([lost_a, lost_b])
    assert len(matches) == 1
    assert matches[0]["match_id"] == "l2_f1"
    assert matches[0]["similarity_score"] == 100.0

    # Reverse order: stronger match first, weaker match second (hits s <= prev)
    matches_rev_order = engine.find_matches([lost_b, lost_a])
    assert len(matches_rev_order) == 1
    assert matches_rev_order[0]["similarity_score"] == 100.0

    # Reverse direction: source is Found, candidate is Lost -> match_id still {lost}_{found}
    engine_rev = MatchEngine(FakeRepo([lost_b]))
    rev_matches = engine_rev.find_matches([found_bob])
    assert rev_matches[0]["match_id"] == "l2_f1"


def test_engine_supports_custom_policy_and_empty_reports():
    class ConstantPolicy(MatchingPolicy):
        def calculate_score(self, source: dict, candidate: dict) -> tuple[float, list[str]]:
            return 40.0, []

    found = _make_report("f1", author_id="bob", rtype="Found")
    lost = _make_report("l1", author_id="alice", rtype="Lost")
    engine = MatchEngine(FakeRepo([found]), policy=ConstantPolicy(), minimum_score=50)
    assert engine.find_matches([]) == []
    assert engine.find_matches([lost]) == []
